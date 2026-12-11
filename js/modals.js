// Modal and secondary view helper module for mimi Loop
import { Storage } from './storage.js';
import { I18n } from './i18n.js';

export const ModalHelper = {
  // 해설(문법) 접이식 영역의 아이콘·라벨을 현재 열림 상태와 언어에 맞춘다.
  syncGrammarToggleLabel() {
    const content = document.getElementById('grammarContent');
    if (!content) return;
    const hidden = content.classList.contains('hidden');
    const chevron = document.getElementById('grammarChevron');
    const label = document.getElementById('grammarToggleLabel');
    if (chevron) chevron.textContent = hidden ? 'expand_more' : 'expand_less';
    if (label) label.textContent = hidden ? I18n.t('grammarToggleOpen', '해설 펼치기') : I18n.t('grammarToggleClose', '해설 가리기');
  },

  bindTutorialModal() {
    const actionTooltip = document.getElementById('actionTooltip');
    const closeTooltipBtn = document.getElementById('closeTooltipBtn');
    if (actionTooltip && !Storage.isTutorialSeen()) {
      actionTooltip.classList.remove('hidden');
      const dismissTooltip = () => {
        actionTooltip.classList.add('hidden');
        Storage.setTutorialSeen();
      };
      if (closeTooltipBtn) closeTooltipBtn.addEventListener('click', dismissTooltip);
    }

    const tutorialModal = document.getElementById('tutorialModal');
    const closeTutorialBtn = document.getElementById('closeTutorialBtn');
    const toggleTutorial = (show) => {
      tutorialModal.classList.toggle('hidden', !show);
      tutorialModal.classList.toggle('flex', show);
    };
    closeTutorialBtn?.addEventListener('click', () => toggleTutorial(false));
    document.getElementById('showTutorialBtn')?.addEventListener('click', () => toggleTutorial(true));
    tutorialModal?.addEventListener('click', (e) => {
      if (e.target === tutorialModal) toggleTutorial(false);
    });
  },

  bindWordPopup() {
    const wordPopup = document.getElementById('wordPopupModal');
    const closeWordPopup = () => {
      wordPopup.classList.add('hidden');
      wordPopup.classList.remove('flex');
    };
    ['closeWordPopupBtn', 'confirmWordPopupBtn'].forEach((id) => {
      document.getElementById(id)?.addEventListener('click', closeWordPopup);
    });
    wordPopup?.addEventListener('click', (e) => {
      if (e.target === wordPopup) closeWordPopup();
    });
  },

  bindAccordions() {
    document.getElementById('toggleGrammarBody')?.addEventListener('click', () => {
      document.getElementById('grammarContent').classList.toggle('hidden');
      this.syncGrammarToggleLabel();
    });

    document.getElementById('togglePlaylistHeader')?.addEventListener('click', () => {
      const isHidden = document.getElementById('playlistContainer').classList.toggle('hidden');
      document.getElementById('playlistChevron').textContent = isHidden ? 'expand_more' : 'expand_less';
    });
  },

  bindKeyboard(onPlay, onPrev, onNext) {
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        onPlay();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        onPrev();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        onNext();
      }
    });
  },

  setupCycle(id, cycles, getter, setter, applyFn) {
    document.getElementById(id)?.addEventListener('click', () => {
      const current = getter();
      const idx = cycles.findIndex((v) => Math.abs(v - current) < 0.02);
      applyFn(cycles[(idx + 1) % cycles.length], setter);
    });
  }
};


