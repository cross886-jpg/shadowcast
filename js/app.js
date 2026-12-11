// Main application coordinator
import { Storage } from './storage.js';
import { DataLoader } from './data-loader.js';
import { AudioPlayer } from './audio-player.js';
import { UIRenderer } from './ui-render.js';
import { SettingsView, getEffectiveTheme } from './settings.js';
import { ProgressView } from './progress.js';
import { ModalHelper } from './modals.js';
import { LangHelper } from './lang.js';
import { OnboardingView } from './onboarding.js';
import { I18n } from './i18n.js';

let appState = {
  uiLang: Storage.getUiLang(),
  currentLang: Storage.getLang(),
  currentLevel: Storage.getLevel(),
  currentCategory: Storage.getCategory(),
  currentSentenceId: null,
  isEsHidden: false,
  isKoHidden: false,
  onlyBookmarks: false,
  filterMode: null, // null | 'completed' | 'uncompleted' | 'bookmarks'
  settings: Storage.getSettings()
};

async function init() {
  const domIds = [
    'spanishText', 'koreanText', 'spanishContainer', 'koreanContainer',
    'completeBtn', 'completeIcon', 'bookmarkBtn', 'bookmarkIcon', 'resetRepeatBtn',
    'phaseBadge', 'phaseIcon', 'phaseText', 'countdownTimer',
    'audioTimeLabel', 'vocabContainer', 'verbsContainer', 'verbsSection',
    'playlistContainer', 'scopeSelect', 'scopeProgressText', 'scopeProgressBar',
    'playIconSpan', 'repeatChipLabel', 'speedChipLabel', 'waitChipLabel'
  ];
  const domMap = Object.fromEntries(domIds.map((id) => [id, document.getElementById(id)]));
  domMap.progressFill = document.getElementById('speakingProgressFill');

  UIRenderer.init(domMap);
  LangHelper.applyLanguageUI(appState.currentLang, appState.uiLang, UIRenderer, AudioPlayer);
  const theme = getEffectiveTheme(appState.settings.theme, appState.settings.nightAutoDark);
  document.documentElement.classList.toggle('dark', theme === 'dark');

  if (appState.settings.defaultTextExposure === 'hide_es') appState.isEsHidden = true;
  else if (appState.settings.defaultTextExposure === 'hide_ko') appState.isKoHidden = true;

  await I18n.load(appState.uiLang);
  I18n.applyDOM();
  if (!appState.settings.autoExpandVerbs) {
    document.getElementById('grammarContent')?.classList.add('hidden');
    document.getElementById('grammarChevron').textContent = 'expand_more';
    document.getElementById('grammarToggleLabel').textContent = I18n.t('grammarToggleOpen', '해설 펼치기');
  }
  await DataLoader.loadAll(appState.currentLang);

  AudioPlayer.setSpeed(appState.settings.speed);
  AudioPlayer.setWaitMultiplier(appState.settings.waitMultiplier);
  AudioPlayer.setRepeatCount(appState.settings.repeatCount);
  UIRenderer.updateMultiplierChips(AudioPlayer.repeatCount, AudioPlayer.speed, AudioPlayer.waitMultiplier);

  AudioPlayer.setCallbacks({
    onPhaseChange: (phase, data) => {
      UIRenderer.renderPhase(phase, data);
      domMap.playIconSpan.textContent = AudioPlayer.isPlaying && !AudioPlayer.isPaused ? 'pause' : 'play_arrow';
    },
    onProgress: (phase, progress, remaining) => {
      UIRenderer.updateProgress(phase, progress, remaining);
    },
    onPrevious: () => document.getElementById('transportPrev').click(),
    onNext: () => document.getElementById('transportNext').click(),
    onTtsUnavailable: () => LangHelper.showTtsNotice(),
    onSentenceComplete: (sentence) => {
      const list = getCurrentList();
      if (appState.settings.autoAdvance && list.length > 0) {
        selectSentence(getAdjacentId(list, sentence.id, 1), true);
      } else {
        AudioPlayer.stop();
        refreshPlaylist();
        updateScopeStats();
      }
    }
  });

  SettingsView.init({
    onSettingChange: (changes) => {
      appState.settings = { ...appState.settings, ...changes };
      Storage.saveSettings(appState.settings);

      if (changes.speed !== undefined) AudioPlayer.setSpeed(changes.speed);
      if (changes.repeatCount !== undefined) AudioPlayer.setRepeatCount(changes.repeatCount);
      if (changes.waitMultiplier !== undefined) AudioPlayer.setWaitMultiplier(changes.waitMultiplier);
      if (changes.theme !== undefined || changes.nightAutoDark !== undefined) {
        const theme = getEffectiveTheme(appState.settings.theme, appState.settings.nightAutoDark);
        document.documentElement.classList.toggle('dark', theme === 'dark');
      }
      if (changes.defaultTextExposure !== undefined) {
        appState.isEsHidden = changes.defaultTextExposure === 'hide_es';
        appState.isKoHidden = changes.defaultTextExposure === 'hide_ko';
        const s = DataLoader.getById(appState.currentSentenceId);
        if (s) UIRenderer.renderCard(s, Storage.isBookmarked(s.id), Storage.isCompleted(s.id), appState.isEsHidden, appState.isKoHidden);
      }
      if (changes.autoExpandVerbs !== undefined) {
        document.getElementById('grammarContent')?.classList.toggle('hidden', !changes.autoExpandVerbs);
        document.getElementById('grammarChevron').textContent = changes.autoExpandVerbs ? 'expand_less' : 'expand_more';
        document.getElementById('grammarToggleLabel').textContent = changes.autoExpandVerbs ? I18n.t('grammarToggleClose', '해설 가리기') : I18n.t('grammarToggleOpen', '해설 펼치기');
      }

      UIRenderer.updateMultiplierChips(AudioPlayer.repeatCount, AudioPlayer.speed, AudioPlayer.waitMultiplier);
      SettingsView.renderOptions(appState.settings);
    },
    onClearCompleted: () => { UIRenderer.updateCompletionUI(false); refreshPlaylist(); updateScopeStats(); },
    onProfileChange: (profile) => UIRenderer.updateHeaderProfile(profile),
    onOpenProgress: () => ProgressView.open(),
    onLanguageChange: (uiLang, targetLang) => handleLanguageChange(uiLang, targetLang)
  });

  ProgressView.init({
    onSelectFilter: (mode) => applyFilterMode(mode, true),
    onSelectLevel: (lvl) => setStudyLevel(lvl),
    onSelectCategory: (cat, lvl) => setStudyCategory(cat, lvl)
  });

  UIRenderer.updateHeaderProfile(Storage.getProfile());
  UIRenderer.updateLevelChipsUI(appState.currentLevel);
  populateCategories();

  const currentList = getCurrentList();
  const initialSentence = getResumeSentence(currentList);
  selectSentence(initialSentence?.id || null, false);

  bindEventListeners(domMap);
  if (Storage.needsLangOnboarding()) {
    OnboardingView.open((uiLang, targetLang) => handleLanguageChange(uiLang, targetLang));
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
}

function handleLanguageChange(uiLang, targetLang) {
  return LangHelper.applyLanguages(uiLang, targetLang, {
    appState, Storage, DataLoader, AudioPlayer, UIRenderer, I18n, toggleBookmarkMode,
    onAfterLoad: (targetChanged) => {
      UIRenderer.updateMultiplierChips(AudioPlayer.repeatCount, AudioPlayer.speed, AudioPlayer.waitMultiplier);
      UIRenderer.renderActiveFilterBanner(appState.filterMode, () => clearFilterMode());
      UIRenderer.updatePlaylistTitle(appState.filterMode, appState.onlyBookmarks);
      const isGrammarHidden = document.getElementById('grammarContent')?.classList.contains('hidden');
      document.getElementById('grammarToggleLabel').textContent = isGrammarHidden ? I18n.t('grammarToggleOpen', '해설 펼치기') : I18n.t('grammarToggleClose', '해설 가리기');
      populateCategories();
      const s = targetChanged ? getResumeSentence(getCurrentList()) : DataLoader.getById(appState.currentSentenceId);
      selectSentence(s?.id || null, false);
      SettingsView.renderOptions(appState.settings);
      SettingsView.renderLanguages(appState.uiLang, appState.currentLang);
      SettingsView.updateStats(DataLoader.getAll().length, appState.currentLevel);
    }
  });
}

function getActiveFilterIds() {
  const ids = appState.onlyBookmarks ? Storage.getBookmarks() : null;
  if (!appState.filterMode) return ids;
  if (appState.filterMode === 'completed') {
    const done = Storage.getCompleted();
    return ids ? ids.filter((id) => done.includes(id)) : done;
  }
  if (appState.filterMode === 'uncompleted') {
    const done = new Set(Storage.getCompleted());
    return (ids || DataLoader.getAll().map((s) => s.id)).filter((id) => !done.has(id));
  }
  const bm = Storage.getBookmarks();
  return ids ? ids.filter((id) => bm.includes(id)) : bm;
}

function getCurrentList() {
  return DataLoader.filter(appState.currentLevel, appState.currentCategory, getActiveFilterIds());
}

function applyFilterMode(mode, resetScope = false) {
  if (resetScope) {
    if (appState.onlyBookmarks) toggleBookmarkMode(false);
    appState.currentLevel = 'all';
    appState.currentCategory = 'all';
    Storage.setLevel('all');
    Storage.setCategory('all');
    UIRenderer.updateLevelChipsUI('all');
  }
  appState.filterMode = mode;
  UIRenderer.renderActiveFilterBanner(mode, () => clearFilterMode());
  UIRenderer.updatePlaylistTitle(mode, appState.onlyBookmarks);
  populateCategories();
  selectSentence(getResumeSentence(getCurrentList())?.id || null, false);
}

function clearFilterMode() {
  appState.filterMode = null;
  UIRenderer.renderActiveFilterBanner(null);
  UIRenderer.updatePlaylistTitle(null, appState.onlyBookmarks);
  populateCategories();
  selectSentence(getResumeSentence(getCurrentList())?.id || null, false);
}

function resetToHome() {
  AudioPlayer.stop();
  SettingsView.close();
  ProgressView.close();
  if (appState.onlyBookmarks) toggleBookmarkMode(false);
  if (appState.filterMode) clearFilterMode();
  else {
    const list = getCurrentList();
    selectSentence(getResumeSentence(list)?.id || null, false);
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function setStudyLevel(level) {
  setStudyCategory('all', level);
}

function setStudyCategory(category, level) {
  clearFilterMode();
  if (level) {
    appState.currentLevel = level;
    Storage.setLevel(level);
    UIRenderer.updateLevelChipsUI(level);
  }
  appState.currentCategory = category;
  Storage.setCategory(category);
  populateCategories();
  selectSentence(getResumeSentence(getCurrentList())?.id || null, false);
}

function getResumeSentence(list) {
  if (!list || list.length === 0) return null;
  if (!appState.settings.prioritizeUncompleted) {
    const lastId = Storage.getLastId();
    if (lastId) {
      const found = list.find((s) => s.id === lastId);
      if (found) return found;
    }
    return list[0];
  }
  const completed = Storage.getCompleted();
  return list.find((s) => !completed.includes(s.id)) || list[0] || null;
}

function getAdjacentId(list, currentId, dir = 1) {
  if (!list || list.length === 0) return null;
  const idx = list.findIndex((s) => s.id === currentId);
  if (dir < 0) return (idx <= 0 ? list[list.length - 1] : list[idx - 1]).id;
  return (idx === -1 || idx >= list.length - 1 ? list[0] : list[idx + 1]).id;
}

function syncScopeUI(sentence) {
  if (!sentence) return;
  const sentenceLevel = sentence.level.toLowerCase();
  const sentenceCategory = sentence.category || I18n.t('otherCategory', '기타');

  if (appState.currentLevel !== 'all' && appState.currentLevel !== sentenceLevel) {
    appState.currentLevel = sentenceLevel;
    Storage.setLevel(sentenceLevel);
    populateCategories();
  }
  if (appState.currentCategory !== 'all' && appState.currentCategory !== sentenceCategory) {
    appState.currentCategory = sentenceCategory;
    Storage.setCategory(sentenceCategory);
  }

  UIRenderer.updateLevelChipsUI(appState.currentLevel);
  const scopeSelect = document.getElementById('scopeSelect');
  if (scopeSelect && Array.from(scopeSelect.options).some((o) => o.value === sentenceCategory)) {
    scopeSelect.value = sentenceCategory;
  }
}

function selectSentence(id, autoPlay = false) {
  const sentence = id ? DataLoader.getById(id) : null;
  if (!sentence) {
    appState.currentSentenceId = null;
    AudioPlayer.stop();
    const emptyMsg = appState.onlyBookmarks
      ? { title: I18n.t('emptyBookmarks'), desc: I18n.t('emptyBookmarksDesc') }
      : appState.filterMode === 'uncompleted'
        ? { title: I18n.t('emptyUncompleted'), desc: I18n.t('emptyUncompletedDesc') }
        : { title: I18n.t('emptyDefault'), desc: I18n.t('emptyDefaultDesc') };
    UIRenderer.renderCard(null, false, false, appState.isEsHidden, appState.isKoHidden, emptyMsg);
    UIRenderer.renderVocab([]);
    UIRenderer.renderVerbs([]);
    refreshPlaylist();
    updateScopeStats();
    return;
  }

  appState.currentSentenceId = sentence.id;
  Storage.setLastId(sentence.id);
  syncScopeUI(sentence);

  const isBookmarked = Storage.isBookmarked(sentence.id);
  const isCompleted = Storage.isCompleted(sentence.id);
  UIRenderer.renderCard(sentence, isBookmarked, isCompleted, appState.isEsHidden, appState.isKoHidden);
  UIRenderer.renderVocab(sentence.vocab);
  UIRenderer.renderVerbs(sentence.verbs);

  refreshPlaylist();
  updateScopeStats();

  if (autoPlay) AudioPlayer.start(sentence);
  else AudioPlayer.stop();
}

function handleToggleComplete(id) {
  const isDone = Storage.toggleCompleted(id);
  if (appState.filterMode === 'uncompleted' || appState.filterMode === 'completed') {
    populateCategories();
  }
  if (id === appState.currentSentenceId) {
    UIRenderer.updateCompletionUI(isDone);
    if (isDone) {
      const nextId = getAdjacentId(getCurrentList(), id, 1);
      selectSentence(nextId, AudioPlayer.isPlaying);
      return;
    }
  }
  refreshPlaylist();
  updateScopeStats();
}

function refreshPlaylist() {
  const currentList = getCurrentList();
  const completed = Storage.getCompleted();
  const bookmarks = Storage.getBookmarks();
  const emptyMsg = appState.onlyBookmarks ? I18n.t('emptyBookmarks') : appState.filterMode === 'uncompleted' ? I18n.t('emptyUncompleted') : I18n.t('emptyDefault');
  UIRenderer.renderPlaylist(currentList, appState.currentSentenceId, completed, bookmarks, (id) => {
    selectSentence(id, true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, handleToggleComplete, emptyMsg);
}

function updateScopeStats() {
  const list = getCurrentList();
  const completed = Storage.getCompleted();
  const doneCount = list.filter((s) => completed.includes(s.id)).length;
  UIRenderer.renderScopeProgress(doneCount, list.length);
}

function populateCategories() {
  const scopeSelect = document.getElementById('scopeSelect');
  const cats = DataLoader.getCategories(appState.currentLevel, getActiveFilterIds());
  const total = cats.reduce((acc, c) => acc + c.count, 0);

  if (cats.length === 0) {
    scopeSelect.innerHTML = `<option value="all">${appState.onlyBookmarks ? I18n.t('noBookmarksScope', '즐겨찾기 없음') : I18n.t('allCategories', '전체 주제')} (0)</option>`;
    appState.currentCategory = 'all';
    return;
  }

  const labelPrefix = appState.onlyBookmarks ? I18n.t('allBookmarks', '즐겨찾기 전체') : I18n.t('allCategories', '전체 주제');
  scopeSelect.innerHTML = `<option value="all">${labelPrefix} (${total})</option>` +
    cats.map((c) => `<option value="${c.name}">${I18n.tCategory(c.name)} (${c.count})</option>`).join('');

  if (appState.currentCategory !== 'all' && !cats.some((c) => c.name === appState.currentCategory)) {
    appState.currentCategory = 'all';
    Storage.setCategory('all');
  }
  scopeSelect.value = appState.currentCategory;
}

function applySetting(key, val, setter) {
  setter(val);
  appState.settings[key] = val;
  Storage.saveSettings(appState.settings);
  UIRenderer.updateMultiplierChips(AudioPlayer.repeatCount, AudioPlayer.speed, AudioPlayer.waitMultiplier);
  SettingsView.renderOptions(appState.settings);
}

function toggleBookmarkMode(targetState) {
  appState.onlyBookmarks = typeof targetState === 'boolean' ? targetState : !appState.onlyBookmarks;
  UIRenderer.renderBookmarkHeader(appState.onlyBookmarks);
  UIRenderer.updatePlaylistTitle(appState.filterMode, appState.onlyBookmarks);

  populateCategories();
  const currentList = getCurrentList();
  if (currentList.length > 0) {
    const exists = currentList.some((s) => s.id === appState.currentSentenceId);
    selectSentence(exists ? appState.currentSentenceId : getResumeSentence(currentList)?.id || currentList[0].id, false);
  } else {
    selectSentence(null, false);
  }
}

function bindEventListeners(domMap) {
  // Level switcher
  document.querySelectorAll('.level-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.currentLevel = btn.dataset.level;
      appState.currentCategory = 'all';
      Storage.setLevel(appState.currentLevel);
      Storage.setCategory('all');
      UIRenderer.updateLevelChipsUI(appState.currentLevel);
      populateCategories();
      const currentList = getCurrentList();
      selectSentence(getResumeSentence(currentList)?.id || null, false);
    });
  });

  // Category select
  domMap.scopeSelect.addEventListener('change', (e) => {
    appState.currentCategory = e.target.value;
    Storage.setCategory(appState.currentCategory);
    const currentList = getCurrentList();
    selectSentence(getResumeSentence(currentList)?.id || null, false);
  });

  // Complete & Bookmark toggles
  domMap.completeBtn.addEventListener('click', () => {
    if (appState.currentSentenceId) handleToggleComplete(appState.currentSentenceId);
  });
  domMap.bookmarkBtn.addEventListener('click', () => {
    if (!appState.currentSentenceId) return;
    const isBookmarked = Storage.toggleBookmark(appState.currentSentenceId);
    if (appState.onlyBookmarks && !isBookmarked) {
      populateCategories();
      selectSentence(getCurrentList()[0]?.id || null, AudioPlayer.isPlaying);
    } else {
      UIRenderer.updateBookmarkUI(isBookmarked);
      populateCategories();
      syncScopeUI(DataLoader.getById(appState.currentSentenceId));
      refreshPlaylist();
      updateScopeStats();
    }
  });
  domMap.resetRepeatBtn?.addEventListener('click', () => {
    const sentence = DataLoader.getById(appState.currentSentenceId);
    if (sentence) AudioPlayer.start(sentence);
  });
  document.getElementById('toggleUncompletedFilterBtn')?.addEventListener('click', () => {
    if (appState.filterMode === 'uncompleted') clearFilterMode();
    else applyFilterMode('uncompleted', false);
  });

  // Visibility buttons
  const setupToggle = (btnId, key, container) => {
    document.getElementById(btnId).addEventListener('click', () => {
      appState[key] = !appState[key];
      container.style.opacity = appState[key] ? '0' : '1';
      container.style.pointerEvents = appState[key] ? 'none' : 'auto';
      UIRenderer.updateVisibilityUI(appState.isEsHidden, appState.isKoHidden);
    });
  };
  setupToggle('toggleEsBtn', 'isEsHidden', domMap.spanishContainer);
  setupToggle('toggleKoBtn', 'isKoHidden', domMap.koreanContainer);

  // Modals & Popups
  ModalHelper.bindTutorialModal();
  ModalHelper.bindWordPopup();
  ModalHelper.bindAccordions();
  ModalHelper.bindKeyboard(
    () => document.getElementById('transportMainPlay').click(),
    () => document.getElementById('transportPrev').click(),
    () => document.getElementById('transportNext').click()
  );

  // Transport
  document.getElementById('transportPrev').addEventListener('click', () => {
    const prevId = getAdjacentId(getCurrentList(), appState.currentSentenceId, -1);
    if (prevId) selectSentence(prevId, AudioPlayer.isPlaying);
  });

  document.getElementById('transportNext').addEventListener('click', () => {
    const nextId = getAdjacentId(getCurrentList(), appState.currentSentenceId, 1);
    if (nextId) selectSentence(nextId, AudioPlayer.isPlaying);
  });

  document.getElementById('transportMainPlay').addEventListener('click', () => {
    if (!AudioPlayer.isPlaying) {
      const sentence = DataLoader.getById(appState.currentSentenceId);
      if (sentence) AudioPlayer.start(sentence);
    } else {
      AudioPlayer.togglePause();
      domMap.playIconSpan.textContent = AudioPlayer.isPaused ? 'play_arrow' : 'pause';
    }
  });

  // Multiplier chips cycle
  ModalHelper.setupCycle('repeatChip', [1, 2, 3, 5, 10, 0], () => AudioPlayer.repeatCount, (v) => AudioPlayer.setRepeatCount(v), (val, s) => applySetting('repeatCount', val, s));
  ModalHelper.setupCycle('speedChip', [0.7, 0.85, 1.0, 1.2, 1.5], () => AudioPlayer.speed, (v) => AudioPlayer.setSpeed(v), (val, s) => applySetting('speed', val, s));
  ModalHelper.setupCycle('waitChip', [0.7, 1.0, 1.2, 1.5, 1.8], () => AudioPlayer.waitMultiplier, (v) => AudioPlayer.setWaitMultiplier(v), (val, s) => applySetting('waitMultiplier', val, s));

  // Header buttons
  document.getElementById('headerLogo')?.addEventListener('click', resetToHome);
  document.getElementById('headerBookmarkBtn').addEventListener('click', () => toggleBookmarkMode());
  document.getElementById('headerBackBtn').addEventListener('click', () => toggleBookmarkMode(false));
  document.getElementById('headerSettingsBtn').addEventListener('click', () => {
    AudioPlayer.stop();
    SettingsView.open(appState, DataLoader.getAll().length);
  });

  const openProgress = () => { AudioPlayer.stop(); ProgressView.open(); };
  document.getElementById('headerProgressBtn')?.addEventListener('click', openProgress);
  document.getElementById('scopeProgressBtn')?.addEventListener('click', openProgress);
}
document.addEventListener('DOMContentLoaded', init);
