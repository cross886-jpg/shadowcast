// On-demand MP3 language pack manager using per-language Cache Storage.
const CACHE_PREFIX = 'shadowcast-audio-';
const BATCH_SIZE = 6;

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
    const totalCount = sentences.length;
    if (!('caches' in window)) {
      return { supported: false, cachedCount: 0, totalCount, installed: false };
    }
    const cache = await caches.open(this.getCacheName(lang));
    const keys = await cache.keys();
    const cachedCount = keys.length;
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

  async download(lang, sentences = [], onProgress = () => {}, signalObj = { cancelled: false }) {
    if (!('caches' in window)) return { done: 0, total: sentences.length, failed: sentences.length };
    const urls = this.getUrls(sentences, lang);
    const total = urls.length;
    if (total === 0) return { done: 0, total: 0, failed: 0 };

    const cache = await caches.open(this.getCacheName(lang));
    let done = 0;
    let failed = 0;
    const missing = [];

    for (const url of urls) {
      const hit = await cache.match(url);
      if (hit) done += 1;
      else missing.push(url);
    }
    onProgress({ done, total, failed });

    for (let i = 0; i < missing.length; i += BATCH_SIZE) {
      if (signalObj.cancelled) break;
      const batch = missing.slice(i, i + BATCH_SIZE);
      await Promise.all(
        batch.map(async (url) => {
          if (signalObj.cancelled) return;
          const res = await fetch(url);
          if (res.ok) await cache.put(url, res);
          else failed += 1;
          done += 1;
          onProgress({ done, total, failed });
        })
      );
    }
    return { done, total, failed };
  },

  async clear(lang) {
    if (!('caches' in window)) return false;
    return caches.delete(this.getCacheName(lang));
  }
};
