// Internationalization (i18n) resource manager for mimi Loop.
let currentLocale = 'ko';
let translations = {};

const TENSE_MAP = {
  en: {
    '직설법': 'Indicative', '접속법': 'Subjunctive', '조건법': 'Conditional', '가능법': 'Conditional',
    '가능보조/조건법': 'Conditional', '현재완료': 'Present Perfect', '과거완료': 'Past Perfect',
    '대과거': 'Pluperfect', '점과거': 'Preterite', '단순과거': 'Preterite', '불완료과거': 'Imperfect',
    '불완과거': 'Imperfect', '선과거': 'Imperfect', '현재진행': 'Present Prog.', '현재분사': 'Gerund',
    '긍정명령': 'Affirm. Imperative', '부정명령': 'Neg. Imperative', '정중명령': 'Polite Imperative',
    '공손 요청': 'Polite Request', '동사원형': 'Infinitive', '동사 원형': 'Infinitive', '원형': 'Infinitive',
    '수동태': 'Passive', '비인칭': 'Impersonal', '간접화법': 'Reported', '추측': 'Conjecture',
    '현재': 'Present', '과거': 'Past', '미래': 'Future', '명령': 'Imperative',
    '1인칭 단수': '1st Sg.', '2인칭 단수': '2nd Sg.', '3인칭 단수': '3rd Sg.',
    '1인칭 복수': '1st Pl.', '2인칭 복수': '2nd Pl.', '3인칭 복수': '3rd Pl.',
    '대명사': 'pronoun', '가능보조': 'Modal', '완료': 'perfect',
    '(수동의 se)': '(passive se)', '(수동)': '(passive)', '(-se형)': '(-se form)'
  },
  es: {
    '직설법': 'Indicativo', '접속법': 'Subjuntivo', '조건법': 'Condicional', '가능법': 'Condicional',
    '가능보조/조건법': 'Condicional', '현재완료': 'Pret. perfecto', '과거완료': 'Pluscuamperfecto',
    '대과거': 'Pluscuamperfecto', '점과거': 'Pret. indefinido', '단순과거': 'Pret. indefinido',
    '불완료과거': 'Imperfecto', '불완과거': 'Imperfecto', '선과거': 'Imperfecto',
    '현재진행': 'Gerundio', '현재분사': 'Gerundio', '긍정명령': 'Imperativo af.',
    '부정명령': 'Imperativo neg.', '정중명령': 'Imperativo formal', '공손 요청': 'Petición cortés',
    '동사원형': 'Infinitivo', '동사 원형': 'Infinitivo', '원형': 'Infinitivo',
    '수동태': 'Pasiva', '비인칭': 'Impersonal', '간접화법': 'Estilo ind.', '추측': 'Conjetura',
    '현재': 'Presente', '과거': 'Pasado', '미래': 'Futuro', '명령': 'Imperativo',
    '1인칭 단수': '1.ª sg.', '2인칭 단수': '2.ª sg.', '3인칭 단수': '3.ª sg.',
    '1인칭 복수': '1.ª pl.', '2인칭 복수': '2.ª pl.', '3인칭 복수': '3.ª pl.',
    '대명사': 'pronombre', '가능보조': 'Modal', '완료': 'perfecto',
    '(수동의 se)': '(se pasivo)', '(수동)': '(pasiva)', '(-se형)': '(forma -se)'
  },
  ja: {
    '직설법': '直説法', '접속법': '接続法', '조건법': '条件法', '가능법': '可能法',
    '가능보조/조건법': '条件法', '현재완료': '現在完了', '과거완료': '過去完了',
    '대과거': '大過去', '점과거': '点過去', '단순과거': '点過去', '불완료과거': '線過去',
    '불완과거': '線過去', '선과거': '線過去', '현재진행': '現在進行', '현재분사': '現在分詞',
    '긍정명령': '肯定命令', '부정명령': '否定命令', '정중명령': '丁寧命令', '공손 요청': '丁寧依頼',
    '동사원형': '不定詞', '동사 원형': '不定詞', '원형': '不定詞',
    '수동태': '受動態', '비인칭': '非人称', '간접화법': '間接話法', '추측': '推量',
    '현재': '現在', '과거': '過去', '미래': '未来', '명령': '命令',
    '1인칭 단수': '1人称単数', '2인칭 단수': '2人称単数', '3인칭 단수': '3人称単数',
    '1인칭 복수': '1人称複数', '2인칭 복수': '2人称複数', '3인칭 복수': '3人称複数',
    '대명사': '代名詞', '가능보조': '可能補助', '완료': '完了',
    '(수동의 se)': '(受動のse)', '(수동)': '(受動)', '(-se형)': '(-se形)'
  }
};

export const I18n = {
  getLocale() {
    return currentLocale;
  },

  async load(locale = 'ko') {
    currentLocale = locale;
    const res = await fetch(`./i18n/${locale}.json`);
    translations = res.ok ? await res.json() : await fetch('./i18n/ko.json').then((r) => r.json());
    return translations;
  },

  t(key, fallback = '', vars = null) {
    // A key that exists with an empty value stays empty instead of showing the key name.
    let str = Object.hasOwn(translations, key) ? translations[key] : fallback || key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll(`{${k}}`, String(v));
      }
    }
    return str;
  },

  tCategory(name) {
    return translations.categories?.[name] || name;
  },

  tPos(pos) {
    if (!pos) return '';
    return translations.posTerms?.[pos] || pos;
  },

  // 언어별로 표시되는 언어 이름은 각 언어의 고유 표기를 그대로 쓴다.
  langName(code) {
    return { ko: '한국어', en: 'English', es: 'Español', ja: '日本語' }[code] || code;
  },

  tHideLang(code) {
    const key = { ko: 'hideLangKo', en: 'hideLangEn', es: 'hideLangEs', ja: 'hideLangJa' }[code];
    return key ? this.t(key) : '';
  },

  tTense(tense) {
    if (!tense || currentLocale === 'ko') return tense || '';
    const map = TENSE_MAP[currentLocale];
    if (!map) return tense;
    let out = tense;
    for (const [k, v] of Object.entries(map)) {
      out = out.replaceAll(k, v);
    }
    return out;
  },

  applyDOM() {
    document.documentElement.lang = currentLocale;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const val = this.t(el.dataset.i18n);
      if (val) el.textContent = val;
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const val = this.t(el.dataset.i18nAria);
      if (val) el.setAttribute('aria-label', val);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const val = this.t(el.dataset.i18nPlaceholder);
      if (val) el.setAttribute('placeholder', val);
    });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const val = this.t(el.dataset.i18nTitle);
      if (val) el.setAttribute('title', val);
    });
    document.querySelectorAll('[data-i18n-alt]').forEach((el) => {
      const val = this.t(el.dataset.i18nAlt);
      if (val) el.setAttribute('alt', val);
    });
  }
};
