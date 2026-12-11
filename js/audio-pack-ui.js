// Audio pack download UI: 진행률·중단·상태 표시를 한 곳에서 다룬다.
import { AudioPack } from './audio-pack.js';
import { DataLoader } from './data-loader.js';
import { I18n } from './i18n.js';

export const AudioPackUI = {
  download: null, // { lang, controller, done, total, failed }
  lang: null, // 지금 화면에 보이는 학습 언어
  token: 0, // 늦게 도착한 상태 조회 결과를 버리기 위한 번호

  getEls() {
    const statusEl = document.getElementById('settingsAudioPackStatus');
    const dlBtn = document.getElementById('settingsDownloadPackBtn');
    const clearBtn = document.getElementById('settingsClearPackBtn');
    const cancelBtn = document.getElementById('settingsCancelPackBtn');
    const progressWrap = document.getElementById('settingsAudioPackProgress');
    const progressBar = document.getElementById('settingsAudioPackProgressBar');
    if (!statusEl || !dlBtn || !clearBtn) return null;
    return { statusEl, dlBtn, clearBtn, cancelBtn, progressWrap, progressBar };
  },

  setProgress(els, done, total) {
    if (!els.progressWrap || !els.progressBar) return;
    els.progressWrap.classList.remove('hidden');
    const pct = total > 0 ? Math.max(2, Math.min(100, Math.round((done / total) * 100))) : 0;
    els.progressBar.style.width = `${pct}%`;
  },

  renderIdle(targetLang, { cachedCount, totalCount, installed }) {
    const els = this.getEls();
    if (!els) return;
    els.cancelBtn?.classList.add('hidden');
    els.progressWrap?.classList.add('hidden');
    if (els.progressBar) els.progressBar.style.width = '0%';

    // 어떤 경우에도 버튼은 다시 누를 수 있는 상태로 돌려 놓는다.
    els.dlBtn.disabled = false;
    els.dlBtn.classList.remove('opacity-40', 'cursor-not-allowed');

    if (totalCount === 0) {
      els.statusEl.textContent = I18n.t('audioPackNoData', '음성팩 · 문장 데이터 없음');
      els.dlBtn.classList.add('hidden');
      els.clearBtn.classList.toggle('hidden', cachedCount === 0);
    } else if (installed) {
      els.statusEl.textContent = I18n.t('audioPackInstalled', '음성팩 · 다운로드됨 ({cached}/{total})', { cached: cachedCount, total: totalCount });
      els.dlBtn.classList.add('hidden');
      els.clearBtn.classList.remove('hidden');
    } else {
      els.statusEl.textContent = I18n.t('audioPackNeeded', '음성팩 · 다운로드 필요 ({cached}/{total})', { cached: cachedCount, total: totalCount });
      els.dlBtn.classList.remove('hidden');
      els.clearBtn.classList.toggle('hidden', cachedCount === 0);
    }

    els.dlBtn.onclick = () => this.startDownload(targetLang);

    els.clearBtn.onclick = async () => {
      if (this.download) return;
      els.clearBtn.disabled = true;
      try {
        await AudioPack.clear(targetLang);
      } finally {
        els.clearBtn.disabled = false;
        if (this.lang === targetLang) await this.updateStatus(targetLang);
      }
    };
  },

  renderDownloading(targetLang, done, total, failed) {
    const els = this.getEls();
    if (!els) return;
    els.dlBtn.classList.add('hidden');
    els.clearBtn.classList.add('hidden');
    els.cancelBtn?.classList.remove('hidden');
    if (els.cancelBtn) els.cancelBtn.onclick = () => this.cancelDownload();
    this.setProgress(els, done, total);
    els.statusEl.textContent = failed > 0
      ? I18n.t('audioPackDownloadingFailed', '음성팩 다운로드 중 {done}/{total} · 실패 {failed}', { done, total, failed })
      : I18n.t('audioPackDownloading', '음성팩 다운로드 중 {done}/{total}', { done, total });
  },

  cancelDownload() {
    const dl = this.download;
    if (!dl) return;
    this.download = null;
    // 이미 받은 파일은 캐시에 남겨 두고, 진행 중인 요청만 끊는다.
    dl.controller.abort();
  },

  async startDownload(lang) {
    // 동시에 두 번 돌지 않게 한다.
    if (this.download) return null;
    const els = this.getEls();
    if (!els) return null;

    const sentences = DataLoader.getAll();
    const controller = new AbortController();
    this.download = { lang, controller, done: 0, total: sentences.length, failed: 0 };
    this.renderDownloading(lang, 0, sentences.length, 0);

    let result = null;
    try {
      result = await AudioPack.download(lang, sentences, ({ done, total, failed }) => {
        const dl = this.download;
        if (!dl || dl.controller !== controller) return;
        dl.done = done;
        dl.total = total;
        dl.failed = failed;
        // 다운로드 중 다른 학습 언어로 바뀌었으면 그 화면은 건드리지 않는다.
        if (this.lang !== lang) return;
        this.renderDownloading(lang, done, total, failed);
      }, { signal: controller.signal });
    } catch (err) {
      if (!err || err.name !== 'AbortError') {
        result = { done: 0, total: sentences.length, failed: sentences.length, cancelled: false };
      }
    } finally {
      const dl = this.download;
      if (dl && dl.controller === controller) this.download = null;
      // 예외가 나도 버튼은 반드시 되살아난다.
      els.dlBtn.disabled = false;
      els.dlBtn.classList.remove('opacity-40', 'cursor-not-allowed');
      if (this.lang === lang) await this.updateStatus(lang);
    }
    return result;
  },

  async updateStatus(targetLang) {
    const els = this.getEls();
    if (!els) return;

    // 학습 언어가 다운로드 도중에 바뀌면 이전 언어 다운로드를 중단한다.
    if (this.download && this.download.lang !== targetLang) {
      this.cancelDownload();
    }
    this.lang = targetLang;

    const token = (this.token += 1);
    const sentences = DataLoader.getAll();
    const status = await AudioPack.getStatus(targetLang, sentences);
    // 그사이 다른 언어로 다시 그렸으면 이 결과는 버린다.
    if (token !== this.token || this.lang !== targetLang) return;

    if (this.download && this.download.lang === targetLang) {
      const dl = this.download;
      this.renderDownloading(targetLang, dl.done, dl.total, dl.failed);
      return;
    }
    this.renderIdle(targetLang, status);
  }
};
