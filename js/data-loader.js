// Data loader module: Fetches and indexes local curriculum JSON files by learning language code.
let currentLang = 'es';
let allSentences = [];
let sentencesById = new Map();

export const DataLoader = {
  getLanguage() {
    return currentLang;
  },

  getDataFiles(lang = 'es') {
    return [
      `./data/${lang}/a1_part1.json`,
      `./data/${lang}/a1_part2.json`,
      `./data/${lang}/a2.json`,
      `./data/${lang}/b1.json`,
      `./data/${lang}/b2.json`
    ];
  },

  async loadAll(lang = 'es') {
    currentLang = lang;
    const files = this.getDataFiles(lang);
    const jsonLists = await Promise.all(
      files.map((url) => fetch(url).then((res) => (res.ok ? res.json() : [])))
    );

    allSentences = jsonLists.flat().sort((a, b) => (a.number || 0) - (b.number || 0));
    sentencesById = new Map(allSentences.map((s) => [s.id, s]));
    return allSentences;
  },

  getText(sentence, lang = currentLang) {
    return sentence?.[lang] || sentence?.target || sentence?.es || '';
  },

  getMeaning(sentence, uiLang = 'ko') {
    return sentence?.translations?.[uiLang] || sentence?.[uiLang] || sentence?.ko || '';
  },

  getAll() {
    return allSentences;
  },

  getById(id) {
    return sentencesById.get(id);
  },

  getCategories(level = 'all', bookmarkIds = null) {
    let targetSentences = level === 'all'
      ? allSentences
      : allSentences.filter((s) => s.level.toLowerCase() === level.toLowerCase());

    if (bookmarkIds) {
      targetSentences = targetSentences.filter((s) => bookmarkIds.includes(s.id));
    }

    const catMap = new Map();
    for (const item of targetSentences) {
      const cat = item.category || '기타';
      catMap.set(cat, (catMap.get(cat) || 0) + 1);
    }
    return Array.from(catMap.entries()).map(([name, count]) => ({ name, count }));
  },

  filter(level = 'all', category = 'all', bookmarkIds = null) {
    return allSentences.filter((item) => {
      const matchesLevel = level === 'all' || item.level.toLowerCase() === level.toLowerCase();
      const matchesCategory = category === 'all' || item.category === category;
      const matchesBookmark = !bookmarkIds || bookmarkIds.includes(item.id);
      return matchesLevel && matchesCategory && matchesBookmark;
    });
  }
};
