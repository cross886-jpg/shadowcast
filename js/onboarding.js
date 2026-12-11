// First-time language onboarding overlay controller.
import { Storage } from './storage.js';
import { LangHelper } from './lang.js';
import { DataLoader } from './data-loader.js';
import { AudioPack } from './audio-pack.js';
import { I18n } from './i18n.js';

let selectedUi = 'ko';
let selectedTarget = 'es';
let onCompleteCb = () => {};

function renderSelectors() {
  selectedTarget = LangHelper.resolveTargetLang(selectedUi, selectedTarget);
  LangHelper.renderSelector(
    document.getElementById('onboardingUiLangGrid'),
    selectedUi,
    null,
    (code) => {
      selectedUi = code;
      renderSelectors();
    }
  );
  LangHelper.renderSelector(
    document.getElementById('onboardingTargetLangGrid'),
    selectedTarget,
    selectedUi,
    (code) => {
      selectedTarget = code;
      renderSelectors();
    }
  );
}

export const OnboardingView = {
  open(onComplete) {
    const modal = document.getElementById('langOnboardingModal');
    if (!modal) return;

    selectedUi = Storage.getUiLang();
    selectedTarget = LangHelper.resolveTargetLang(selectedUi, Storage.getLang());
    onCompleteCb = onComplete || (() => {});

    renderSelectors();
    modal.classList.remove('hidden');
    modal.classList.add('flex');

    const startBtn = document.getElementById('startLangOnboardingBtn');
    const statusBox = document.getElementById('onboardingDownloadStatus');
    const statusText = document.getElementById('onboardingDownloadText');
    const statusBar = document.getElementById('onboardingDownloadBar');
    const skipBtn = document.getElementById('skipOnboardingDownloadBtn');

    if (startBtn) {
      startBtn.onclick = async () => {
        Storage.setLangOnboarded();
        startBtn.disabled = true;
        startBtn.classList.add('opacity-60');
        await onCompleteCb(selectedUi, selectedTarget);

        const sentences = DataLoader.getAll();
        const status = await AudioPack.getStatus(selectedTarget, sentences);
        const signalObj = { cancelled: false };
        if (skipBtn) {
          skipBtn.onclick = () => { signalObj.cancelled = true; };
        }

        if (!status.installed && status.totalCount > 0 && statusBox) {
          statusBox.classList.remove('hidden');
          await AudioPack.download(selectedTarget, sentences, ({ done, total }) => {
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            if (statusText) statusText.textContent = I18n.t('audioPackDownloading', '음성팩 다운로드 중 {done}/{total}', { done, total });
            if (statusBar) statusBar.style.width = `${pct}%`;
          }, signalObj);
          if (statusText && !signalObj.cancelled) statusText.textContent = I18n.t('audioPackDone', '다운로드 완료 ({total}/{total})', { total: status.totalCount });
        }

        modal.classList.add('hidden');
        modal.classList.remove('flex');
        startBtn.disabled = false;
        startBtn.classList.remove('opacity-60');
        statusBox?.classList.add('hidden');
      };
    }
  }
};
