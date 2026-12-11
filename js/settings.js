// Settings view management module: Synchronizes study options, theme, and real progress metrics.
import { Storage } from './storage.js';
import { LangHelper } from './lang.js';
import { DataLoader } from './data-loader.js';
import { AudioPack } from './audio-pack.js';
import { I18n } from './i18n.js';

const DEFAULT_AVATAR_SRC = './icons/logo.png';

let appCallbacks = {
  onSettingChange: () => {},
  onClearCompleted: () => {},
  onOpenProgress: () => {},
  onLanguageChange: () => {}
};

function getEffectiveTheme(themeSetting, nightAutoDark) {
  if (nightAutoDark) {
    const hour = new Date().getHours();
    if (hour >= 19 || hour < 6) return 'dark';
  }
  if (themeSetting === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return themeSetting;
}

export const SettingsView = {
  viewElement: null,

  init(callbacks) {
    appCallbacks = { ...appCallbacks, ...callbacks };
    this.viewElement = document.getElementById('settingsView');
    this.bindEvents();
  },

  open(state, totalSentences) {
    this.totalSentences = totalSentences;
    this.currentLevel = state.currentLevel;
    this.updateStats(totalSentences, state.currentLevel);
    this.renderLanguages(state.uiLang, state.currentLang);
    this.renderOptions(state.settings);
    this.viewElement.classList.remove('hidden');
    window.scrollTo(0, 0);
  },

  close() {
    this.viewElement.classList.add('hidden');
  },

  updateStats(totalSentences = 440, currentLevel = 'all') {
    const completed = Storage.getCompleted();
    const bookmarks = Storage.getBookmarks();
    const profile = Storage.getProfile();
    const completedCount = completed.length;
    const bookmarkCount = bookmarks.length;
    const pct = totalSentences > 0 ? Math.round((completedCount / totalSentences) * 100) : 0;

    const nameElem = document.getElementById('settingsProfileName');
    if (nameElem) nameElem.textContent = profile.name;

    const initialsElem = document.getElementById('settingsAvatarInitials');
    const photoElem = document.getElementById('settingsAvatarPhoto');
    if (photoElem) {
      photoElem.src = profile.photo || DEFAULT_AVATAR_SRC;
      photoElem.classList.remove('hidden');
      initialsElem?.classList.add('hidden');
    }

    const completedElem = document.getElementById('settingsCompletedCount');
    if (completedElem) completedElem.textContent = I18n.t('settingsProgressCount', '{done} / {total}문장 ({pct}%)', { done: completedCount, total: totalSentences, pct });

    const summaryElem = document.getElementById('settingsProfileSummary');
    if (summaryElem) summaryElem.textContent = I18n.t('settingsProfileSummary', '{done}문장 완료 · {bm}문장 즐겨찾기', { done: completedCount, bm: bookmarkCount });

    const levelBadge = document.getElementById('settingsLevelBadge');
    if (levelBadge) {
      const levelNames = {
        all: I18n.t('levelBadgeAll', '전체 레벨 도전 중'),
        a1: I18n.t('levelBadgeA1', 'A1 기초 레벨 도전 중'),
        a2: I18n.t('levelBadgeA2', 'A2 초급 레벨 도전 중'),
        b1: I18n.t('levelBadgeB1', 'B1 중급 레벨 도전 중'),
        b2: I18n.t('levelBadgeB2', 'B2 고급 레벨 도전 중')
      };
      levelBadge.textContent = levelNames[currentLevel] || I18n.t('levelBadgeDefault', '섀도잉 진행 중');
    }

    const progressElem = document.getElementById('settingsProgressBar');
    if (progressElem) progressElem.style.width = `${pct}%`;
  },

  renderLanguages(uiLang, targetLang) {
    const safeTarget = LangHelper.resolveTargetLang(uiLang, targetLang);
    LangHelper.renderSelector(
      document.getElementById('settingsUiLangGrid'),
      uiLang,
      null,
      (nextUi) => appCallbacks.onLanguageChange(nextUi, LangHelper.resolveTargetLang(nextUi, safeTarget))
    );
    LangHelper.renderSelector(
      document.getElementById('settingsTargetLangGrid'),
      safeTarget,
      uiLang,
      (nextTarget) => appCallbacks.onLanguageChange(uiLang, nextTarget)
    );
    this.updateAudioPackStatus(safeTarget);
  },

  async updateAudioPackStatus(targetLang) {
    const statusEl = document.getElementById('settingsAudioPackStatus');
    const dlBtn = document.getElementById('settingsDownloadPackBtn');
    const clearBtn = document.getElementById('settingsClearPackBtn');
    if (!statusEl || !dlBtn || !clearBtn) return;

    const sentences = DataLoader.getAll();
    const { cachedCount, totalCount, installed } = await AudioPack.getStatus(targetLang, sentences);
    if (totalCount === 0) {
      statusEl.textContent = I18n.t('audioPackNoData', '음성팩 · 문장 데이터 없음');
      dlBtn.classList.add('hidden');
      clearBtn.classList.toggle('hidden', cachedCount === 0);
    } else if (installed) {
      statusEl.textContent = I18n.t('audioPackInstalled', '음성팩 · 다운로드됨 ({cached}/{total})', { cached: cachedCount, total: totalCount });
      dlBtn.classList.add('hidden');
      clearBtn.classList.remove('hidden');
    } else {
      statusEl.textContent = I18n.t('audioPackNeeded', '음성팩 · 다운로드 필요 ({cached}/{total})', { cached: cachedCount, total: totalCount });
      dlBtn.classList.remove('hidden');
      clearBtn.classList.toggle('hidden', cachedCount === 0);
    }

    dlBtn.onclick = async () => {
      dlBtn.disabled = true;
      await AudioPack.download(targetLang, sentences, ({ done, total }) => {
        statusEl.textContent = I18n.t('audioPackDownloading', '음성팩 다운로드 중 {done}/{total}', { done, total });
      });
      dlBtn.disabled = false;
      this.updateAudioPackStatus(targetLang);
    };

    clearBtn.onclick = async () => {
      await AudioPack.clear(targetLang);
      this.updateAudioPackStatus(targetLang);
    };
  },

  renderOptions(settings) {
    // 1. Repeat Count Options (1, 2, 3, 5, 10, 0)
    document.querySelectorAll('.settings-repeat-btn').forEach((btn) => {
      const val = parseInt(btn.dataset.repeat, 10);
      const isActive = val === settings.repeatCount;
      btn.textContent = val === 0 ? I18n.t('unlimited', '무제한') : `${val}${I18n.t('timesUnit', '회')}`;
      btn.className = `settings-repeat-btn py-2 text-center rounded-lg text-[13px] transition-colors ${
        isActive
          ? 'bg-primary text-on-primary font-bold shadow-sm'
          : 'bg-surface-container-low dark:bg-[#2b241f] text-on-surface-variant hover:text-on-surface font-medium'
      }`;
    });

    // 2. Speech Wait Multiplier (0.7, 1.0, 1.2, 1.5, 1.8)
    document.querySelectorAll('.settings-wait-btn').forEach((btn) => {
      const val = parseFloat(btn.dataset.wait);
      const isActive = Math.abs(val - settings.waitMultiplier) < 0.05;
      btn.className = `settings-wait-btn py-2 text-center rounded-lg text-[13px] transition-colors ${
        isActive
          ? 'bg-primary text-on-primary font-bold shadow-sm'
          : 'bg-surface-container-low dark:bg-[#2b241f] text-on-surface-variant hover:text-on-surface font-medium'
      }`;
    });

    // 3. Audio Speed (0.7, 0.85, 1.0, 1.2, 1.5)
    document.querySelectorAll('.settings-speed-btn').forEach((btn) => {
      const val = parseFloat(btn.dataset.speed);
      const isActive = Math.abs(val - settings.speed) < 0.02;
      btn.className = `settings-speed-btn py-2 text-center rounded-lg text-[13px] transition-colors ${
        isActive
          ? 'bg-primary text-on-primary font-bold shadow-sm'
          : 'bg-surface-container-low dark:bg-[#2b241f] text-on-surface-variant hover:text-on-surface font-medium'
      }`;
    });

    // 4. Auto Advance Checkbox
    const autoAdvanceInput = document.getElementById('settingAutoAdvance');
    if (autoAdvanceInput) autoAdvanceInput.checked = Boolean(settings.autoAdvance);

    // Prioritize Uncompleted Checkbox
    const prioritizeInput = document.getElementById('settingPrioritizeUncompleted');
    if (prioritizeInput) prioritizeInput.checked = Boolean(settings.prioritizeUncompleted);

    // 5. Default Text Exposure ('all', 'hide_es', 'hide_ko')
    document.querySelectorAll('.settings-exposure-btn').forEach((btn) => {
      const val = btn.dataset.exposure;
      const isActive = val === settings.defaultTextExposure;
      btn.className = `settings-exposure-btn py-2 text-center rounded-lg text-[13px] transition-colors ${
        isActive
          ? 'bg-primary text-on-primary font-bold shadow-sm'
          : 'bg-surface-container-low dark:bg-[#2b241f] text-on-surface-variant hover:text-on-surface font-medium'
      }`;
    });

    // 6. Auto Expand Verbs Checkbox
    const autoExpandInput = document.getElementById('settingAutoExpandVerbs');
    if (autoExpandInput) autoExpandInput.checked = Boolean(settings.autoExpandVerbs);

    // 7. Theme Buttons ('light', 'dark', 'system')
    document.querySelectorAll('.settings-theme-card').forEach((btn) => {
      const val = btn.dataset.theme;
      const isActive = val === settings.theme;
      if (isActive) {
        btn.classList.add('border-2', 'border-primary', 'bg-surface-container-low');
        btn.classList.remove('border', 'border-[#e6dfd3]', 'dark:border-[#3d342d]');
        btn.querySelector('.theme-check-icon')?.classList.remove('hidden');
      } else {
        btn.classList.remove('border-2', 'border-primary', 'bg-surface-container-low');
        btn.classList.add('border', 'border-[#e6dfd3]', 'dark:border-[#3d342d]');
        btn.querySelector('.theme-check-icon')?.classList.add('hidden');
      }
    });

    // 8. Night Auto Dark Mode Toggle
    const nightAutoDarkInput = document.getElementById('settingNightAutoDark');
    if (nightAutoDarkInput) nightAutoDarkInput.checked = Boolean(settings.nightAutoDark);
  },

  bindEvents() {
    // Close button
    document.getElementById('closeSettingsViewBtn').addEventListener('click', () => {
      this.close();
    });

    // Repeat count clicks
    document.querySelectorAll('.settings-repeat-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const repeatCount = parseInt(btn.dataset.repeat, 10);
        appCallbacks.onSettingChange({ repeatCount });
      });
    });

    // Wait multiplier clicks
    document.querySelectorAll('.settings-wait-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const waitMultiplier = parseFloat(btn.dataset.wait);
        appCallbacks.onSettingChange({ waitMultiplier });
      });
    });

    // Audio speed clicks
    document.querySelectorAll('.settings-speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const speed = parseFloat(btn.dataset.speed);
        appCallbacks.onSettingChange({ speed });
      });
    });

    // Auto advance toggle
    document.getElementById('settingAutoAdvance').addEventListener('change', (e) => {
      appCallbacks.onSettingChange({ autoAdvance: e.target.checked });
    });

    // Default text exposure clicks
    document.querySelectorAll('.settings-exposure-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const defaultTextExposure = btn.dataset.exposure;
        appCallbacks.onSettingChange({ defaultTextExposure });
      });
    });

    // Auto expand verbs toggle
    document.getElementById('settingAutoExpandVerbs').addEventListener('change', (e) => {
      appCallbacks.onSettingChange({ autoExpandVerbs: e.target.checked });
    });

    // Theme card clicks
    document.querySelectorAll('.settings-theme-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const theme = btn.dataset.theme;
        appCallbacks.onSettingChange({ theme });
      });
    });

    // Night auto dark toggle
    document.getElementById('settingNightAutoDark').addEventListener('change', (e) => {
      appCallbacks.onSettingChange({ nightAutoDark: e.target.checked });
    });

    // Prioritize uncompleted toggle
    document.getElementById('settingPrioritizeUncompleted').addEventListener('change', (e) => {
      appCallbacks.onSettingChange({ prioritizeUncompleted: e.target.checked });
    });

    // Clear completed progress
    document.getElementById('clearCompletedBtn').addEventListener('click', () => {
      if (!confirm(I18n.t('resetConfirm', '암기 완료 기록을 모두 초기화하시겠습니까?'))) return;
      Storage.clearCompleted();
      this.updateStats(this.totalSentences, this.currentLevel);
      appCallbacks.onClearCompleted();
    });

    // Direct navigation to 'My Progress' screen
    const navigateToProgress = () => {
      this.close();
      if (appCallbacks.onOpenProgress) {
        appCallbacks.onOpenProgress();
      }
    };

    const linkBtn = document.getElementById('settingsProgressLinkBtn');
    if (linkBtn) {
      linkBtn.addEventListener('click', navigateToProgress);
      linkBtn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          navigateToProgress();
        }
      });
    }
    const progressTrack = document.getElementById('progressTrackClick');
    if (progressTrack) {
      progressTrack.addEventListener('click', navigateToProgress);
    }

    // Profile Edit Modal bindings
    const profileModal = document.getElementById('profileEditModal');
    const nameInput = document.getElementById('profileNameInput');
    const nameCount = document.getElementById('profileNameCount');
    const avatarPreview = document.getElementById('modalAvatarPreview');
    const avatarPhoto = document.getElementById('modalAvatarPhoto');
    const photoInput = document.getElementById('profilePhotoInput');
    const deletePhotoBtn = document.getElementById('deletePhotoBtn');
    const deletePhotoDivider = document.getElementById('deletePhotoDivider');

    let currentPhotoData = null;

    const updatePreview = () => {
      const val = nameInput.value.trim();
      const len = nameInput.value.length;
      nameCount.textContent = `${len} / 12`;
      avatarPreview.textContent = val.length >= 2 ? val.substring(0, 2) : (val || I18n.t('defaultAvatar', 'Mimi'));

      avatarPhoto.src = currentPhotoData || DEFAULT_AVATAR_SRC;
      avatarPhoto.classList.remove('hidden');
      avatarPreview.classList.add('hidden');
      deletePhotoBtn.classList.toggle('hidden', !currentPhotoData);
      deletePhotoDivider.classList.toggle('hidden', !currentPhotoData);
    };

    const openProfileModal = () => {
      const profile = Storage.getProfile();
      nameInput.value = profile.name;
      currentPhotoData = profile.photo || null;
      updatePreview();
      profileModal.classList.remove('hidden');
      profileModal.classList.add('flex');
      nameInput.focus();
    };

    const closeProfileModal = () => {
      profileModal.classList.add('hidden');
      profileModal.classList.remove('flex');
    };

    const triggerPhotoSelect = () => {
      photoInput.click();
    };

    document.getElementById('openProfileEditBtn').addEventListener('click', openProfileModal);
    document.getElementById('openProfileEditAvatarBtn').addEventListener('click', openProfileModal);
    document.getElementById('closeProfileModalBtn').addEventListener('click', closeProfileModal);
    document.getElementById('cancelProfileBtn').addEventListener('click', closeProfileModal);

    document.getElementById('triggerPhotoBtn').addEventListener('click', triggerPhotoSelect);
    document.getElementById('selectPhotoTextBtn').addEventListener('click', triggerPhotoSelect);
    document.getElementById('modalAvatarContainer').addEventListener('click', triggerPhotoSelect);

    photoInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        currentPhotoData = event.target.result;
        updatePreview();
      };
      reader.readAsDataURL(file);
      photoInput.value = '';
    });

    deletePhotoBtn.addEventListener('click', () => {
      currentPhotoData = null;
      updatePreview();
    });

    nameInput.addEventListener('input', updatePreview);

    document.getElementById('clearProfileNameBtn').addEventListener('click', () => {
      nameInput.value = '';
      updatePreview();
      nameInput.focus();
    });

    document.getElementById('saveProfileBtn').addEventListener('click', () => {
      const name = nameInput.value.trim();
      if (!name) return;
      const initials = name.length >= 2 ? name.substring(0, 2) : name;
      Storage.saveProfile({
        name,
        initials,
        photo: currentPhotoData
      });
      this.updateStats();
      if (appCallbacks.onProfileChange) {
        appCallbacks.onProfileChange(Storage.getProfile());
      }
      closeProfileModal();
    });

    profileModal.addEventListener('click', (e) => {
      if (e.target === profileModal) {
        closeProfileModal();
      }
    });
  }
};

export { getEffectiveTheme };
