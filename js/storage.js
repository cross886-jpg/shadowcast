// Storage module: Handles localStorage persistence for progress, settings, and bookmarks.
const STORAGE_KEYS = {
  SETTINGS: 'shadowcast_settings',
  COMPLETED: 'shadowcast_completed',
  BOOKMARKS: 'shadowcast_bookmarks',
  LAST_ID: 'shadowcast_last_id',
  PROFILE: 'shadowcast_profile',
  TUTORIAL_SEEN: 'shadowcast_tutorial_seen',
  LEVEL: 'shadowcast_level',
  CATEGORY: 'shadowcast_category',
  STREAK: 'shadowcast_streak'
};

const DEFAULT_PROFILE = {
  name: '학습자',
  initials: '학습',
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
    const raw = localStorage.getItem(STORAGE_KEYS.COMPLETED);
    return raw ? JSON.parse(raw) : [];
  },

  clearCompleted() {
    localStorage.removeItem(STORAGE_KEYS.COMPLETED);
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
    localStorage.setItem(STORAGE_KEYS.COMPLETED, JSON.stringify(list));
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
    localStorage.setItem(STORAGE_KEYS.COMPLETED, JSON.stringify(list));
    return index === -1;
  },

  getBookmarks() {
    const raw = localStorage.getItem(STORAGE_KEYS.BOOKMARKS);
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
    localStorage.setItem(STORAGE_KEYS.BOOKMARKS, JSON.stringify(list));
    return index === -1;
  },

  isBookmarked(id) {
    return this.getBookmarks().includes(id);
  },

  getLastId() {
    return localStorage.getItem(STORAGE_KEYS.LAST_ID);
  },

  setLastId(id) {
    localStorage.setItem(STORAGE_KEYS.LAST_ID, id);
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
    const lvl = localStorage.getItem(STORAGE_KEYS.LEVEL);
    return ['all', 'a1', 'a2', 'b1', 'b2'].includes(lvl) ? lvl : 'all';
  },

  setLevel(level) {
    localStorage.setItem(STORAGE_KEYS.LEVEL, level);
  },

  getCategory() {
    return localStorage.getItem(STORAGE_KEYS.CATEGORY) || 'all';
  },

  setCategory(category) {
    localStorage.setItem(STORAGE_KEYS.CATEGORY, category);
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
