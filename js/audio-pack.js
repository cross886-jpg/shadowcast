// On-demand MP3 language pack manager using per-language Cache Storage.
const CACHE_PREFIX = 'shadowcast-audio-';
const BATCH_SIZE = 6;
const RETRY_LIMIT = 2;
const RETRY_DELAY_MS = 400;

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function absoluteUrl(url) {
  return new URL(url, window.location.href).href;
}

export const AudioPack = {
  getCacheName(lang) {
    return `${CACHE_PREFIX}${lang}`;
  },

  resolveUrl(sentence, lang = 'es', voice = 'female') {
    if (!sentence || !sentence.audioUrl) return '';
    if (typeof sentence.audioUrl === 'string') {
      const raw = sentence.audioUrl.startsWith('/') ? sentence.audioUrl.slice(1) : sentence.audioUrl;
      return raw.startsWith('./') ? raw : `./${raw}`;
    }
    if (sentence.audioUrl[voice]) {
      const raw = sentence.audioUrl[voice];
      const clean = raw.startsWith('/') ? raw.slice(1) : raw;
      return clean.startsWith('./') ? clean : `./${clean}`;
    }
    return '';
  },

  getUrls(sentences = [], lang = 'es') {
    const urls = new Set();
    for (const s of sentences) {
      const u = this.resolveUrl(s, lang);
      if (u) urls.add(u);
    }
    return Array.from(urls);
  },

  async getStatus(lang, sentences = []) {
    const urls = this.getUrls(sentences, lang);
    const totalCount = urls.length;
    if (!('caches' in window)) {
      return { supported: false, cachedCount: 0, totalCount, installed: false };
    }
    const cache = await caches.open(this.getCacheName(lang));
    const keys = await cache.keys();
    const cachedUrls = new Set(keys.map((req) => req.url));
    const cachedCount = urls.filter((url) => cachedUrls.has(absoluteUrl(url))).length;
    return {
      supported: true,
      cachedCount,
      totalCount,
      installed: totalCount > 0 && cachedCount >= totalCount
    };
  },

  async matchCached(url, lang) {
    if (!('caches' in window) || !url) return null;
    const cache = await caches.open(this.getCacheName(lang));
    return (await cache.match(url)) || null;
  },

  // 한 파일을 받는다. 일시적인 네트워크 오류는 몇 번 다시 시도하고,
  // 그래도 실패하면 예외를 던져 호출한 쪽이 실패 건수로 집계하게 한다.
  async fetchWithRetry(url, signal) {
    let lastError = null;
    for (let attempt = 0; attempt <= RETRY_LIMIT; attempt += 1) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        const res = await fetch(url, signal ? { signal } : undefined);
        if (res.ok) return res;
        lastError = new Error(`HTTP ${res.status}`);
      } catch (err) {
        if (err && err.name === 'AbortError') throw err;
        lastError = err;
      }
      if (attempt < RETRY_LIMIT) await delay(RETRY_DELAY_MS * (attempt + 1), signal);
    }
    throw lastError || new Error('fetch failed');
  },

  async download(lang, sentences = [], onProgress = () => {}, options = {}) {
    const signal = options.signal || null;
    if (!('caches' in window)) {
      return { done: 0, total: sentences.length, failed: sentences.length, cancelled: false, unsupported: true };
    }
    const urls = this.getUrls(sentences, lang);
    const total = urls.length;
    if (total === 0) return { done: 0, total: 0, failed: 0, cancelled: false };

    const cache = await caches.open(this.getCacheName(lang));
    let done = 0;
    let failed = 0;
    const missing = [];

    for (const url of urls) {
      if (signal?.aborted) break;
      const hit = await cache.match(url);
      if (hit) done += 1;
      else missing.push(url);
    }
    onProgress({ done, total, failed });

    for (let i = 0; i < missing.length; i += BATCH_SIZE) {
      if (signal?.aborted) break;
      const batch = missing.slice(i, i + BATCH_SIZE);
      // 항목별로 실패를 삼켜, 1건 실패로 전체 다운로드가 멈추지 않게 한다.
      await Promise.all(
        batch.map(async (url) => {
          if (signal?.aborted) return;
          try {
            const res = await this.fetchWithRetry(url, signal);
            await cache.put(url, res);
          } catch (err) {
            if (signal?.aborted) return;
            failed += 1;
          }
          done += 1;
          onProgress({ done, total, failed });
        })
      );
    }

    return { done, total, failed, cancelled: Boolean(signal?.aborted) };
  },

  async clear(lang) {
    if (!('caches' in window)) return false;
    return caches.delete(this.getCacheName(lang));
  }
};
