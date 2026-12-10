// Offline audio store: keeps the sentence MP3s in their own Cache Storage
// bucket so playback can work with no network connection at all.
//
// The bucket name is separate from the app-shell cache in sw.js because the
// service worker deletes every other cache when its version changes; the
// prefix 'shadowcast-audio-' is kept across shell updates.
export const AUDIO_CACHE_NAME = 'shadowcast-audio-v1';

// Three files at a time keeps the network and the UI responsive while the
// whole set (440 files, ~9.7MB) is downloaded.
const DOWNLOAD_CONCURRENCY = 3;

function toAbsolute(url) {
  try {
    return new URL(url, location.href).href;
  } catch (err) {
    return url;
  }
}

export const AudioCache = {
  cacheName: AUDIO_CACHE_NAME,
  concurrency: DOWNLOAD_CONCURRENCY,

  get supported() {
    return typeof caches !== 'undefined' && typeof Response !== 'undefined';
  },

  openCache() {
    return caches.open(this.cacheName);
  },

  // How many of the given audio urls are already stored.
  async countSaved(urls) {
    if (!this.supported) return 0;
    try {
      const cache = await this.openCache();
      const keys = await cache.keys();
      if (!Array.isArray(urls) || urls.length === 0) return keys.length;
      const wanted = new Set(urls.map(toAbsolute));
      let saved = 0;
      for (const request of keys) {
        if (wanted.has(request.url)) saved += 1;
      }
      return saved;
    } catch (err) {
      return 0;
    }
  },

  // Returns a blob: url for a stored file, or null when it is not cached or
  // the cache cannot be read (private mode, quota, storage cleared).
  async getObjectUrl(url) {
    if (!this.supported) return null;
    try {
      const cache = await this.openCache();
      const response = await cache.match(toAbsolute(url));
      if (!response || !response.ok) return null;
      const blob = await response.blob();
      if (!blob || blob.size === 0) return null;
      return URL.createObjectURL(blob);
    } catch (err) {
      return null;
    }
  },

  async clear() {
    if (!this.supported) return false;
    try {
      return await caches.delete(this.cacheName);
    } catch (err) {
      return false;
    }
  },

  // Downloads every url that is not stored yet and skips what is already
  // there, so an interrupted run resumes where it stopped.
  // options.onProgress({ saved, total, added, failed, bytes, active, aborted })
  // options.signal: AbortSignal to stop between files.
  async downloadAll(urls, options = {}) {
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : () => {};
    const signal = options.signal;
    const total = Array.isArray(urls) ? urls.length : 0;

    if (!this.supported) {
      return { saved: 0, total, added: 0, failed: 0, bytes: 0, aborted: false, unsupported: true };
    }
    if (total === 0) {
      return { saved: 0, total, added: 0, failed: 0, bytes: 0, aborted: false };
    }

    const cache = await this.openCache();
    const existing = new Set((await cache.keys()).map((request) => request.url));
    const pending = urls.filter((url) => !existing.has(toAbsolute(url)));

    let saved = total - pending.length;
    let added = 0;
    let failed = 0;
    let bytes = 0;
    let cursor = 0;

    onProgress({ saved, total, added, failed, bytes, active: true, aborted: false });

    const runWorker = async () => {
      while (!(signal && signal.aborted)) {
        const index = cursor;
        cursor += 1;
        if (index >= pending.length) return;
        const absolute = toAbsolute(pending[index]);
        try {
          // A whole-body GET. The browser's own media streaming asks for byte
          // ranges and a 206 response cannot be stored in Cache Storage, which
          // is why the audio has to be fetched here instead of inside a fetch
          // handler of the service worker.
          const response = await fetch(absolute, { cache: 'no-store' });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const size = Number(response.headers.get('content-length')) || 0;
          await cache.put(absolute, response);
          added += 1;
          saved += 1;
          bytes += size;
        } catch (err) {
          failed += 1;
        }
        onProgress({ saved, total, added, failed, bytes, active: true, aborted: false });
      }
    };

    const workerCount = Math.min(DOWNLOAD_CONCURRENCY, pending.length);
    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

    const aborted = Boolean(signal && signal.aborted);
    onProgress({ saved, total, added, failed, bytes, active: false, aborted });
    return { saved, total, added, failed, bytes, aborted };
  }
};
