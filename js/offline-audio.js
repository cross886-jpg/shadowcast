// Settings section for offline audio: downloads every sentence MP3 into the
// audio cache and shows the state of that store.
import { AudioCache } from './audio-cache.js';
import { AudioPlayer } from './audio-player.js';
import { DataLoader } from './data-loader.js';

// Measured on the 440 bundled files: 9,676,224 bytes in total.
const AVERAGE_AUDIO_BYTES = 22000;

function formatMb(bytes) {
  const mb = bytes / 1000000;
  return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)}MB`;
}

export const OfflineAudioView = {
  urls: [],
  controller: null,
  running: false,
  els: {},

  init() {
    this.els = {
      status: document.getElementById('offlineAudioStatus'),
      barWrap: document.getElementById('offlineAudioBarWrap'),
      bar: document.getElementById('offlineAudioBar'),
      progressText: document.getElementById('offlineAudioProgressText'),
      startBtn: document.getElementById('offlineAudioStartBtn'),
      cancelBtn: document.getElementById('offlineAudioCancelBtn'),
      deleteBtn: document.getElementById('offlineAudioDeleteBtn')
    };
    if (!this.els.startBtn) return;

    this.els.startBtn.addEventListener('click', () => this.start());
    this.els.cancelBtn?.addEventListener('click', () => this.cancel());
    this.els.deleteBtn?.addEventListener('click', () => this.removeAll());
    this.refresh();
  },

  getUrls() {
    if (this.urls.length > 0) return this.urls;
    const lang = DataLoader.getLanguage() || 'es';
    const sentences = DataLoader.getAll();
    if (sentences.length === 0) return [];
    this.urls = sentences.map((sentence) => AudioPlayer.getAudioUrl(sentence, lang, 'female'));
    return this.urls;
  },

  // Reloads the stored count. Called every time the settings screen opens and
  // after a download run; a live run keeps drawing its own progress instead.
  async refresh() {
    if (this.running) return;
    const urls = this.getUrls();
    const total = urls.length;
    if (total === 0) return;

    if (!AudioCache.supported) {
      this.setStatus('이 브라우저에서는 오프라인 음성 저장을 지원하지 않습니다.');
      this.els.barWrap.classList.add('hidden');
      this.els.startBtn.classList.add('hidden');
      return;
    }

    const saved = await AudioCache.countSaved(urls);
    if (this.running) return;
    this.renderIdle(saved, total);
  },

  estimateBytes(count) {
    return count * AVERAGE_AUDIO_BYTES;
  },

  setStatus(text) {
    if (this.els.status) this.els.status.textContent = text;
  },

  setStartButton(label, disabled = false, hidden = false) {
    const btn = this.els.startBtn;
    if (!btn) return;
    btn.textContent = label;
    btn.disabled = disabled;
    btn.classList.toggle('hidden', hidden);
    btn.classList.toggle('opacity-50', disabled);
    btn.classList.toggle('cursor-not-allowed', disabled);
  },

  formatProgress(state) {
    const percent = state.total > 0 ? Math.round((state.saved / state.total) * 100) : 0;
    return { percent };
  },

  renderIdle(saved, total, result = null) {
    const complete = saved >= total;
    const remaining = Math.max(0, total - saved);

    if (this.els.barWrap) this.els.barWrap.classList.toggle('hidden', saved === 0);
    if (this.els.bar) this.els.bar.style.width = `${total > 0 ? Math.round((saved / total) * 100) : 0}%`;
    if (this.els.progressText) this.els.progressText.textContent = `${saved} / ${total}개`;
    this.els.cancelBtn?.classList.add('hidden');
    this.els.deleteBtn?.classList.toggle('hidden', saved === 0);

    if (complete) {
      this.setStatus(`모두 저장됨 (${total} / ${total}개 · 약 ${formatMb(this.estimateBytes(total))}) · 인터넷 없이 재생됩니다.`);
      this.setStartButton('저장 완료', true);
      return;
    }

    if (result && result.failed > 0) {
      this.setStatus(`${saved} / ${total}개 저장됨 · ${result.failed}개 실패 — 버튼을 다시 눌러 이어받아 주세요.`);
    } else if (saved === 0) {
      this.setStatus(`음성 ${total}개(약 ${formatMb(this.estimateBytes(total))})를 저장하면 인터넷 없이 재생됩니다.`);
    } else {
      this.setStatus(`저장된 음성 ${saved} / ${total}개 · 남은 ${remaining}개(약 ${formatMb(this.estimateBytes(remaining))})`);
    }

    this.setStartButton(saved === 0 ? '음성 저장' : '이어서 저장', false);
  },

  renderProgress(state, total) {
    const { percent } = this.formatProgress({ ...state, total });
    if (this.els.barWrap) this.els.barWrap.classList.remove('hidden');
    if (this.els.bar) this.els.bar.style.width = `${percent}%`;
    if (this.els.progressText) this.els.progressText.textContent = `${percent}%`;
    this.setStatus(
      `저장 중… ${state.saved} / ${total}개 · ${formatMb(state.bytes)} / 약 ${formatMb(this.estimateBytes(total))}`
    );
    this.setStartButton('중단', false, true);
    this.els.cancelBtn?.classList.remove('hidden');
    this.els.deleteBtn?.classList.add('hidden');
  },

  setBusy(busy) {
    this.running = busy;
    this.els.cancelBtn?.classList.toggle('hidden', !busy);
  },

  async start() {
    if (this.running) return;
    const urls = this.getUrls();
    if (urls.length === 0) return;

    this.controller = new AbortController();
    this.setBusy(true);
    this.setStartButton('중단', false, true);
    this.els.deleteBtn?.classList.add('hidden');

    const result = await AudioCache.downloadAll(urls, {
      signal: this.controller.signal,
      onProgress: (state) => this.renderProgress(state, urls.length)
    });

    this.controller = null;
    this.setBusy(false);

    if (result.unsupported) {
      this.setStatus('이 브라우저에서는 오프라인 음성 저장을 지원하지 않습니다.');
      return;
    }

    const saved = await AudioCache.countSaved(urls);
    this.renderIdle(saved, urls.length, result);
    if (result.aborted) {
      this.setStatus(`저장을 중단했습니다 · ${saved} / ${urls.length}개 저장됨 · 버튼을 다시 누르면 이어서 받습니다.`);
      this.setStartButton('이어서 저장', false);
    }
  },

  cancel() {
    if (this.controller) this.controller.abort();
  },

  async removeAll() {
    if (this.running) return;
    if (!confirm('저장된 오프라인 음성을 모두 삭제할까요? 다시 들으려면 새로 받아야 합니다.')) return;
    await AudioCache.clear();
    this.renderIdle(0, this.getUrls().length);
  }
};
