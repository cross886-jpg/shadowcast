// Storage module: Handles localStorage persistence for progress, settings, and bookmarks.
import { detectDeviceLanguages } from './lang.js';

const STORAGE_KEYS = {
  SETTINGS: 'shadowcast_settings',
  COMPLETED: 'shadowcast_completed',
  BOOKMARKS: 'shadowcast_bookmarks',
  LAST_ID: 'shadowcast_last_id',
  PROFILE: 'shadowcast_profile',
  TUTORIAL_SEEN: 'shadowcast_tutorial_seen',
  LEVEL: 'shadowcast_level',
  CATEGORY: 'shadowcast_category',
  STREAK: 'shadowcast_streak',
  LANG: 'shadowcast_lang',
  UI_LANG: 'shadowcast_ui_lang',
  LANG_ONBOARDED: 'shadowcast_lang_onboarded'
};

const SUPPORTED_LANGS = ['ko', 'en', 'es', 'ja'];
const LEGACY_LANG_KEYS = [
  STORAGE_KEYS.COMPLETED,
  STORAGE_KEYS.BOOKMARKS,
  STORAGE_KEYS.LAST_ID,
  STORAGE_KEYS.LEVEL,
  STORAGE_KEYS.CATEGORY
];

function migrateLegacyEsKeys() {
  for (const baseKey of LEGACY_LANG_KEYS) {
    const legacy = localStorage.getItem(baseKey);
    const nextKey = `${baseKey}_es`;
    if (legacy !== null && localStorage.getItem(nextKey) === null) {
      localStorage.setItem(nextKey, legacy);
    }
  }
}

migrateLegacyEsKeys();

function langKey(baseKey) {
  const lang = localStorage.getItem(STORAGE_KEYS.LANG);
  const targetLang = SUPPORTED_LANGS.includes(lang) ? lang : detectDeviceLanguages().targetLang;
  return `${baseKey}_${targetLang}`;
}

const DEFAULT_PROFILE = {
  name: 'Mimi',
  initials: 'Mi',
  photo: null
};

const DEFAULT_SETTINGS = {
  repeatCount: 2,
  speed: 1.0,
  waitMultiplier: 1.2,
  theme: 'light',
  nightAutoDark: false,
  autoAdvance: true,
  defaultTextExposure: 'all',
  autoExpandVerbs: true,
  prioritizeUncompleted: true
};

const VALID_SPEEDS = [0.7, 0.85, 1.0, 1.2, 1.5];
const VALID_WAIT_MULTIPLIERS = [0.7, 1.0, 1.2, 1.5, 1.8];

export const Storage = {
  getSettings() {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    const settings = raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
    if (!VALID_SPEEDS.includes(settings.speed)) {
      settings.speed = 1.0;
    }
    if (!VALID_WAIT_MULTIPLIERS.includes(settings.waitMultiplier)) {
      settings.waitMultiplier = 1.2;
    }
    return settings;
  },

  saveSettings(settings) {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  },

  getCompleted() {
    const raw = localStorage.getItem(langKey(STORAGE_KEYS.COMPLETED));
    return raw ? JSON.parse(raw) : [];
  },

  clearCompleted() {
    localStorage.removeItem(langKey(STORAGE_KEYS.COMPLETED));
    return [];
  },

  setCompleted(id, isDone) {
    const list = this.getCompleted();
    const index = list.indexOf(id);
    if (isDone && index === -1) {
      list.push(id);
    } else if (!isDone && index !== -1) {
      list.splice(index, 1);
    }
    localStorage.setItem(langKey(STORAGE_KEYS.COMPLETED), JSON.stringify(list));
    return list;
  },

  isCompleted(id) {
    return this.getCompleted().includes(id);
  },

  toggleCompleted(id) {
    const list = this.getCompleted();
    const index = list.indexOf(id);
    if (index === -1) {
      list.push(id);
    } else {
      list.splice(index, 1);
    }
    localStorage.setItem(langKey(STORAGE_KEYS.COMPLETED), JSON.stringify(list));
    return index === -1;
  },

  getBookmarks() {
    const raw = localStorage.getItem(langKey(STORAGE_KEYS.BOOKMARKS));
    return raw ? JSON.parse(raw) : [];
  },

  toggleBookmark(id) {
    const list = this.getBookmarks();
    const index = list.indexOf(id);
    if (index === -1) {
      list.push(id);
    } else {
      list.splice(index, 1);
    }
    localStorage.setItem(langKey(STORAGE_KEYS.BOOKMARKS), JSON.stringify(list));
    return index === -1;
  },

  isBookmarked(id) {
    return this.getBookmarks().includes(id);
  },

  getLastId() {
    return localStorage.getItem(langKey(STORAGE_KEYS.LAST_ID));
  },

  setLastId(id) {
    localStorage.setItem(langKey(STORAGE_KEYS.LAST_ID), id);
  },

  getProfile() {
    const raw = localStorage.getItem(STORAGE_KEYS.PROFILE);
    if (!raw) return { ...DEFAULT_PROFILE };
    return { ...DEFAULT_PROFILE, ...JSON.parse(raw) };
  },

  saveProfile(profile) {
    localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(profile));
    return profile;
  },

  isTutorialSeen() {
    return localStorage.getItem(STORAGE_KEYS.TUTORIAL_SEEN) === 'true';
  },

  setTutorialSeen() {
    localStorage.setItem(STORAGE_KEYS.TUTORIAL_SEEN, 'true');
  },

  getLevel() {
    const lvl = localStorage.getItem(langKey(STORAGE_KEYS.LEVEL));
    return ['all', 'a1', 'a2', 'b1', 'b2'].includes(lvl) ? lvl : 'all';
  },

  setLevel(level) {
    localStorage.setItem(langKey(STORAGE_KEYS.LEVEL), level);
  },

  getCategory() {
    return localStorage.getItem(langKey(STORAGE_KEYS.CATEGORY)) || 'all';
  },

  setCategory(category) {
    localStorage.setItem(langKey(STORAGE_KEYS.CATEGORY), category);
  },

  getLang() {
    const lang = localStorage.getItem(STORAGE_KEYS.LANG);
    return SUPPORTED_LANGS.includes(lang) ? lang : detectDeviceLanguages().targetLang;
  },

  setLang(lang) {
    localStorage.setItem(STORAGE_KEYS.LANG, SUPPORTED_LANGS.includes(lang) ? lang : 'es');
  },

  getUiLang() {
    const lang = localStorage.getItem(STORAGE_KEYS.UI_LANG);
    return SUPPORTED_LANGS.includes(lang) ? lang : detectDeviceLanguages().uiLang;
  },

  setUiLang(lang) {
    localStorage.setItem(STORAGE_KEYS.UI_LANG, SUPPORTED_LANGS.includes(lang) ? lang : 'ko');
  },

  setLangOnboarded() {
    localStorage.setItem(STORAGE_KEYS.LANG_ONBOARDED, 'true');
  },

  needsLangOnboarding() {
    if (localStorage.getItem(STORAGE_KEYS.LANG_ONBOARDED) === 'true') return false;
    const hasExistingData = [
      STORAGE_KEYS.COMPLETED,
      STORAGE_KEYS.BOOKMARKS,
      STORAGE_KEYS.LAST_ID,
      STORAGE_KEYS.SETTINGS,
      STORAGE_KEYS.TUTORIAL_SEEN,
      STORAGE_KEYS.LANG
    ].some((k) => localStorage.getItem(k) !== null);
    if (hasExistingData) {
      this.setLangOnboarded();
      return false;
    }
    return true;
  },

  getStreak() {
    const raw = localStorage.getItem(STORAGE_KEYS.STREAK);
    const today = new Date().toISOString().slice(0, 10);
    if (!raw) {
      const initial = { count: 1, lastDate: today };
      localStorage.setItem(STORAGE_KEYS.STREAK, JSON.stringify(initial));
      return 1;
    }
    const data = JSON.parse(raw);
    if (data.lastDate === today) {
      return data.count || 1;
    }
    const last = new Date(data.lastDate);
    const cur = new Date(today);
    const diffDays = Math.round((cur - last) / (1000 * 60 * 60 * 24));
    let newCount = 1;
    if (diffDays === 1) {
      newCount = (data.count || 0) + 1;
    }
    localStorage.setItem(STORAGE_KEYS.STREAK, JSON.stringify({ count: newCount, lastDate: today }));
    return newCount;
  }
};
