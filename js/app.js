// Main application coordinator
import { Storage } from './storage.js';
import { DataLoader } from './data-loader.js';
import { AudioPlayer } from './audio-player.js';
import { UIRenderer } from './ui-render.js';
import { SettingsView, getEffectiveTheme } from './settings.js';
import { OfflineAudioView } from './offline-audio.js';
import { ProgressView } from './progress.js';
import { ModalHelper } from './modals.js';
import { I18n } from './i18n.js';

let appState = {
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
    'completeBtn', 'completeIcon', 'bookmarkBtn',
    'bookmarkIcon', 'phaseBadge', 'phaseIcon', 'phaseText', 'countdownTimer',
    'audioTimeLabel', 'vocabContainer', 'verbsContainer', 'verbsSection',
    'playlistContainer', 'scopeSelect', 'scopeProgressText', 'scopeProgressBar',
    'playIconSpan', 'repeatChipLabel', 'speedChipLabel', 'waitChipLabel'
  ];
  const domMap = Object.fromEntries(domIds.map((id) => [id, document.getElementById(id)]));
  domMap.progressFill = document.getElementById('speakingProgressFill');

  UIRenderer.init(domMap);
  const theme = getEffectiveTheme(appState.settings.theme, appState.settings.nightAutoDark);
  document.documentElement.classList.toggle('dark', theme === 'dark');

  if (appState.settings.defaultTextExposure === 'hide_es') appState.isEsHidden = true;
  else if (appState.settings.defaultTextExposure === 'hide_ko') appState.isKoHidden = true;

  if (!appState.settings.autoExpandVerbs) {
    document.getElementById('grammarContent')?.classList.add('hidden');
    document.getElementById('grammarChevron').textContent = 'expand_more';
    document.getElementById('grammarToggleLabel').textContent = '해설 펼치기';
  }

  await I18n.load('ko');
  await DataLoader.loadAll('es');

  AudioPlayer.setSpeed(appState.settings.speed);
  AudioPlayer.setWaitMultiplier(appState.settings.waitMultiplier);
  AudioPlayer.setRepeatCount(appState.settings.repeatCount);
  updateMultiplierChips();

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
    onSentenceComplete: (sentence) => {
      const list = getCurrentList();
      if (appState.settings.autoAdvance && list.length > 0) {
        const idx = list.findIndex((s) => s.id === sentence.id);
        const nextId = (idx === -1 || idx >= list.length - 1 ? list[0] : list[idx + 1]).id;
        selectSentence(nextId, true);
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
        document.getElementById('grammarToggleLabel').textContent = changes.autoExpandVerbs ? '해설 가리기' : '해설 펼치기';
      }

      updateMultiplierChips();
      SettingsView.renderOptions(appState.settings);
    },
    onClearCompleted: () => {
      UIRenderer.updateCompletionUI(false);
      refreshPlaylist();
      updateScopeStats();
    },
    onProfileChange: (profile) => updateHeaderProfile(profile),
    onOpenProgress: () => ProgressView.open()
  });

  ProgressView.init({
    onSelectFilter: (mode) => applyFilterMode(mode),
    onSelectLevel: (lvl) => setStudyLevel(lvl),
    onSelectCategory: (cat, lvl) => setStudyCategory(cat, lvl)
  });

  // Offline audio section of the settings screen (downloads the sentence MP3s).
  OfflineAudioView.init();

  updateHeaderProfile(Storage.getProfile());
  updateLevelChipsUI(appState.currentLevel);
  populateCategories();

  const currentList = getCurrentList();
  const initialSentence = getResumeSentence(currentList);
  selectSentence(initialSentence?.id || null, false);

  bindEventListeners(domMap);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
}

function getActiveBookmarkIds() {
  return appState.onlyBookmarks ? Storage.getBookmarks() : null;
}

function getCurrentList() {
  const baseList = DataLoader.filter(appState.currentLevel, appState.currentCategory, getActiveBookmarkIds());
  if (!appState.filterMode) return baseList;

  const completed = Storage.getCompleted();
  if (appState.filterMode === 'completed') {
    return baseList.filter((s) => completed.includes(s.id));
  }
  if (appState.filterMode === 'uncompleted') {
    return baseList.filter((s) => !completed.includes(s.id));
  }
  if (appState.filterMode === 'bookmarks') {
    const bookmarks = Storage.getBookmarks();
    return baseList.filter((s) => bookmarks.includes(s.id));
  }
  return baseList;
}

function applyFilterMode(mode) {
  appState.filterMode = mode;
  UIRenderer.renderActiveFilterBanner(mode, () => clearFilterMode());
  populateCategories();
  const list = getCurrentList();
  selectSentence(getResumeSentence(list)?.id || null, false);
}

function clearFilterMode() {
  appState.filterMode = null;
  UIRenderer.renderActiveFilterBanner(null);
  populateCategories();
  const list = getCurrentList();
  selectSentence(getResumeSentence(list)?.id || null, false);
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
  clearFilterMode();
  appState.currentLevel = level;
  appState.currentCategory = 'all';
  Storage.setLevel(level);
  Storage.setCategory('all');
  updateLevelChipsUI(level);
  populateCategories();
  const list = getCurrentList();
  selectSentence(getResumeSentence(list)?.id || null, false);
}

function setStudyCategory(category, level) {
  clearFilterMode();
  if (level && level !== 'all') {
    appState.currentLevel = level;
    Storage.setLevel(level);
    updateLevelChipsUI(level);
  }
  appState.currentCategory = category;
  Storage.setCategory(category);
  populateCategories();
  const list = getCurrentList();
  selectSentence(getResumeSentence(list)?.id || null, false);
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

function selectSentence(id, autoPlay = false) {
  const sentence = id ? DataLoader.getById(id) : null;
  if (!sentence) {
    appState.currentSentenceId = null;
    AudioPlayer.stop();
    const emptyMsg = appState.onlyBookmarks
      ? { title: '즐겨찾기한 문장이 없습니다.', desc: '문장 카드의 별표를 눌러 추가해보세요.' }
      : { title: '학습할 문장이 없습니다.', desc: '레벨이나 주제를 변경해보세요.' };
    UIRenderer.renderCard(null, false, false, appState.isEsHidden, appState.isKoHidden, emptyMsg);
    UIRenderer.renderVocab([]);
    UIRenderer.renderVerbs([]);
    refreshPlaylist();
    updateScopeStats();
    return;
  }

  appState.currentSentenceId = sentence.id;
  Storage.setLastId(sentence.id);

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
  if (id === appState.currentSentenceId) {
    UIRenderer.updateCompletionUI(isDone);
  }
  refreshPlaylist();
  updateScopeStats();
}

function refreshPlaylist() {
  const currentList = getCurrentList();
  const completed = Storage.getCompleted();
  const bookmarks = Storage.getBookmarks();
  const emptyMsg = appState.onlyBookmarks ? '즐겨찾기한 문장이 없습니다.' : '표시할 문장이 없습니다.';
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
  const bookmarkIds = getActiveBookmarkIds();
  const cats = DataLoader.getCategories(appState.currentLevel, bookmarkIds);
  const total = cats.reduce((acc, c) => acc + c.count, 0);

  if (cats.length === 0) {
    scopeSelect.innerHTML = `<option value="all">${appState.onlyBookmarks ? '즐겨찾기 없음 (0)' : '전체 주제 (0)'}</option>`;
    appState.currentCategory = 'all';
    return;
  }

  const labelPrefix = appState.onlyBookmarks ? '즐겨찾기 전체' : '전체 주제';
  scopeSelect.innerHTML = `<option value="all">${labelPrefix} (${total})</option>` +
    cats.map((c) => `<option value="${c.name}">${c.name} (${c.count})</option>`).join('');

  if (appState.currentCategory !== 'all' && !cats.some((c) => c.name === appState.currentCategory)) {
    appState.currentCategory = 'all';
    Storage.setCategory('all');
  }
  scopeSelect.value = appState.currentCategory;
}

function updateMultiplierChips() {
  const count = AudioPlayer.repeatCount;
  const label = count === 0 ? '무제한' : `${count}회`;
  const speedLabel = AudioPlayer.speed === 1 ? '1.0x' : `${AudioPlayer.speed}x`;
  document.getElementById('repeatChipLabel').textContent = `반복 ${label}`;
  document.getElementById('speedChipLabel').textContent = `배속 ${speedLabel}`;
  document.getElementById('waitChipLabel').textContent = `대기 ${AudioPlayer.waitMultiplier.toFixed(1)}x`;
}

function applySetting(key, val, setter) {
  setter(val);
  appState.settings[key] = val;
  Storage.saveSettings(appState.settings);
  updateMultiplierChips();
  SettingsView.renderOptions(appState.settings);
}

function updateHeaderProfile(profile) {
  const icon = document.getElementById('headerSettingsIcon');
  const avatar = document.getElementById('headerProfileAvatar');
  if (!icon || !avatar) return;

  if (profile?.photo) {
    avatar.src = profile.photo;
    avatar.classList.remove('hidden');
    icon.classList.add('hidden');
  } else {
    avatar.classList.add('hidden');
    icon.classList.remove('hidden');
  }
}

function toggleBookmarkMode(targetState) {
  appState.onlyBookmarks = typeof targetState === 'boolean' ? targetState : !appState.onlyBookmarks;

  const headerTitle = document.getElementById('headerTitle');
  const headerBackBtn = document.getElementById('headerBackBtn');
  const headerLogo = document.getElementById('headerLogo');
  const headerStarIcon = document.getElementById('headerBookmarkTitleIcon');
  const headerActions = [
    document.getElementById('headerProgressBtn'),
    document.getElementById('headerBookmarkBtn'),
    document.getElementById('headerSettingsBtn')
  ];

  if (appState.onlyBookmarks) {
    headerTitle.textContent = '즐겨찾기';
    headerBackBtn.classList.replace('hidden', 'flex');
    headerLogo.classList.add('hidden');
    headerStarIcon?.classList.remove('hidden');
    headerActions.forEach((el) => el?.classList.add('hidden'));
  } else {
    headerTitle.textContent = 'Shadow Cast';
    headerBackBtn.classList.replace('flex', 'hidden');
    headerLogo.classList.remove('hidden');
    headerStarIcon?.classList.add('hidden');
    headerActions.forEach((el) => el?.classList.remove('hidden'));
  }

  const playlistHeaderLabel = document.getElementById('playlistHeaderLabel');
  if (playlistHeaderLabel) {
    playlistHeaderLabel.textContent = appState.onlyBookmarks ? '즐겨찾기 문장 목록' : '학습 문장 목록';
  }

  populateCategories();
  const currentList = getCurrentList();
  if (currentList.length > 0) {
    const exists = currentList.some((s) => s.id === appState.currentSentenceId);
    selectSentence(exists ? appState.currentSentenceId : getResumeSentence(currentList)?.id || currentList[0].id, false);
  } else {
    selectSentence(null, false);
  }
}

function updateLevelChipsUI(currentLevel) {
  document.querySelectorAll('.level-chip').forEach((btn) => {
    const isActive = btn.dataset.level === currentLevel;
    btn.className = `level-chip flex-1 py-1 rounded-lg text-[13px] whitespace-nowrap text-center ${isActive ? 'bg-primary text-on-primary font-semibold shadow-sm' : 'bg-surface-container text-on-surface-variant'}`;
  });
}

function bindEventListeners(domMap) {
  // Level switcher
  document.querySelectorAll('.level-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.currentLevel = btn.dataset.level;
      appState.currentCategory = 'all';
      Storage.setLevel(appState.currentLevel);
      Storage.setCategory('all');
      updateLevelChipsUI(appState.currentLevel);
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
      refreshPlaylist();
      updateScopeStats();
    }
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
    const list = getCurrentList();
    if (list.length === 0) return;
    const idx = list.findIndex((s) => s.id === appState.currentSentenceId);
    const prevId = (idx <= 0 ? list[list.length - 1] : list[idx - 1]).id;
    selectSentence(prevId, AudioPlayer.isPlaying);
  });

  document.getElementById('transportNext').addEventListener('click', () => {
    const list = getCurrentList();
    if (list.length === 0) return;
    const idx = list.findIndex((s) => s.id === appState.currentSentenceId);
    const nextId = (idx === -1 || idx >= list.length - 1 ? list[0] : list[idx + 1]).id;
    selectSentence(nextId, AudioPlayer.isPlaying);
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
