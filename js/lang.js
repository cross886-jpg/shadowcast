// Language helper: 4-language definitions, shared selector rendering, and language switching.
export const LANG_OPTIONS = [
  { code: 'ko', label: '한국어', flag: '🇰🇷', hideKey: 'hideLangKo' },
  { code: 'en', label: 'English', flag: '🇺🇸', hideKey: 'hideLangEn' },
  { code: 'es', label: 'Español', flag: '🇪🇸', hideKey: 'hideLangEs' },
  { code: 'ja', label: '日本語', flag: '🇯🇵', hideKey: 'hideLangJa' }
];

export function detectDeviceLanguages(nav = typeof navigator !== 'undefined' ? navigator : null) {
  const rawList = Array.isArray(nav?.languages) && nav.languages.length > 0
    ? nav.languages
    : (nav?.language ? [nav.language] : []);
  const first = String(rawList[0] || '').trim().toLowerCase().slice(0, 2);
  const targetDefaults = { ko: 'es', en: 'es', es: 'en', ja: 'en' };
  const uiLang = targetDefaults[first] ? first : 'en';
  return { uiLang, targetLang: targetDefaults[uiLang] };
}

export const LangHelper = {
  resolveTargetLang(uiLang, targetLang) {
    if (targetLang && targetLang !== uiLang) return targetLang;
    return LANG_OPTIONS.find((l) => l.code !== uiLang)?.code || 'es';
  },

  renderSelector(container, selectedCode, disabledCode, onSelect) {
    if (!container) return;
    container.innerHTML = LANG_OPTIONS.map((opt) => {
      const isSelected = opt.code === selectedCode;
      const isDisabled = opt.code === disabledCode;
      const stateCls = isDisabled
        ? 'opacity-40 pointer-events-none bg-surface-container-low dark:bg-[#2b241f] text-on-surface-muted border-[#e6dfd3] dark:border-[#3d342d]'
        : isSelected
          ? 'bg-primary text-on-primary border-primary font-bold shadow-xs cursor-pointer'
          : 'bg-surface-container-low dark:bg-[#2b241f] text-on-surface border-[#e6dfd3] dark:border-[#3d342d] hover:bg-surface-container cursor-pointer active:scale-95';
      return `<button type="button" data-lang="${opt.code}" ${isDisabled ? 'disabled' : ''} class="py-1.5 px-1 rounded-lg border text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 transition-all ${stateCls}"><span>${opt.flag}</span><span class="truncate">${opt.label}</span></button>`;
    }).join('');

    container.querySelectorAll('button[data-lang]:not([disabled])').forEach((btn) => {
      btn.addEventListener('click', () => onSelect(btn.dataset.lang));
    });
  },

  applyLanguageUI(targetLang, uiLang, UIRenderer, AudioPlayer, I18n) {
    UIRenderer.setLanguage(targetLang);
    UIRenderer.setUiLanguage(uiLang);
    AudioPlayer.setLanguage(targetLang);

    const targetMeta = LANG_OPTIONS.find((l) => l.code === targetLang) || LANG_OPTIONS[2];
    const targetBtn = document.getElementById('toggleEsBtn');
    const targetFlag = document.getElementById('toggleTargetFlag');
    if (targetFlag) targetFlag.textContent = targetMeta.flag;
    if (targetBtn) {
      const hideLabel = I18n.t(targetMeta.hideKey);
      targetBtn.setAttribute('aria-label', hideLabel);
      targetBtn.setAttribute('title', hideLabel);
    }

    const uiMeta = LANG_OPTIONS.find((l) => l.code === uiLang) || LANG_OPTIONS[0];
    const uiFlag = document.getElementById('toggleUiFlag');
    if (uiFlag) uiFlag.textContent = uiMeta.flag;
    document.documentElement.lang = uiLang;
  },

  async applyLanguages(uiLang, targetLang, ctx) {
    const { appState, Storage, DataLoader, AudioPlayer, UIRenderer, I18n, onAfterLoad } = ctx;
    const nextTarget = this.resolveTargetLang(uiLang, targetLang);
    const targetChanged = nextTarget !== appState.currentLang;
    const uiChanged = uiLang !== appState.uiLang;
    if (!targetChanged && !uiChanged) return;

    AudioPlayer.stop();
    Storage.setUiLang(uiLang);
    Storage.setLang(nextTarget);
    appState.uiLang = uiLang;
    appState.currentLang = nextTarget;

    if (uiChanged) {
      await I18n.load(uiLang);
      I18n.applyDOM();
    }

    if (targetChanged) {
      appState.currentLevel = Storage.getLevel();
      appState.currentCategory = Storage.getCategory();
      appState.filterMode = null;
      if (appState.onlyBookmarks) ctx.toggleBookmarkMode(false);
      UIRenderer.renderActiveFilterBanner(null);
      UIRenderer.updatePlaylistTitle(null, false);
      await DataLoader.loadAll(nextTarget);
      UIRenderer.updateLevelChipsUI(appState.currentLevel);
    }

    this.applyLanguageUI(nextTarget, uiLang, UIRenderer, AudioPlayer, I18n);
    onAfterLoad(targetChanged);
  },

  showTtsNotice() {
    const notice = document.getElementById('ttsNoticeBanner');
    if (!notice) return;
    notice.classList.remove('hidden');
    notice.classList.add('flex');
    setTimeout(() => {
      notice.classList.add('hidden');
      notice.classList.remove('flex');
    }, 4000);
  }
};
