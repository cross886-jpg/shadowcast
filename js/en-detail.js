// Multi-language sentence detail renderer & localized field resolver (en, ja, ko, es).
import { I18n } from './i18n.js';

export function resolveLocalized(val, uiLang = 'ko') {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    return val[uiLang] || val.ko || Object.values(val).find((v) => typeof v === 'string' && v.trim()) || '';
  }
  return String(val);
}

export function getImpersonalDescription(vb, uiLang = 'ko') {
  const note = resolveLocalized(vb.note, uiLang);
  if (note && note.trim() && (typeof vb.note === 'object' || uiLang === 'ko')) return note;
  if (vb.infinitive === 'haber') {
    const m = typeof vb.meaning === 'string' ? vb.meaning : resolveLocalized(vb.meaning, 'ko');
    if (m && m.includes('해야 한다')) return I18n.t('impersonalHayQue');
    return I18n.t('impersonalHaber');
  }
  if (vb.infinitive === 'hacer') return I18n.t('impersonalWeatherHacer');
  if (vb.infinitive === 'llover') return I18n.t('impersonalWeatherVerb');
  return I18n.t('impersonalGeneric');
}

const KANJI_RE = /[\u4E00-\u9FFF\u3400-\u4DBF々〆ヵヶ]/;

export function getTokenReading(token, vocabList = []) {
  if (!token || !KANJI_RE.test(token)) return '';
  const exact = vocabList.find((v) => v.word === token && v.reading && v.reading !== token);
  if (exact) return exact.reading;
  const partial = vocabList.find((v) => v.word && v.reading && v.reading !== v.word && (v.word.includes(token) || token.includes(v.word)));
  return partial ? partial.reading : '';
}

const FORM_SCHEMAS = {
  en: [
    ['base', 'infinitive', 'formBase'],
    ['past', null, 'formPast'],
    ['pastParticiple', null, 'formPastParticiple'],
    ['thirdPerson', null, 'formThirdPerson'],
    ['ing', 'gerund', '-ing']
  ],
  ja: [
    ['dict', 'base', 'formDict'],
    ['masu', null, 'formMasu'],
    ['te', null, 'formTe'],
    ['ta', null, 'formTa'],
    ['nai', null, 'formNai']
  ],
  ko: [
    ['dict', 'base', 'formDict'],
    ['haeyo', null, 'formHaeyo'],
    ['hapsyo', null, 'formHapsyo'],
    ['past', null, 'formPast'],
    ['future', null, 'formFuture'],
    ['connective', null, 'formConnective'],
    ['neg', null, 'formNeg']
  ]
};

function detectFormSchema(vf, targetLang) {
  if (FORM_SCHEMAS[targetLang]) return FORM_SCHEMAS[targetLang];
  if (vf.masu || vf.te || vf.ta || vf.nai) return FORM_SCHEMAS.ja;
  if (vf.haeyo || vf.hapsyo || vf.future || vf.neg) return FORM_SCHEMAS.ko;
  return FORM_SCHEMAS.en;
}

function createCard(title, icon, bodyHtml) {
  return `
    <div class="p-2.5 rounded-xl bg-white dark:bg-[#2b241f] border border-[#ebe5db] dark:border-[#3d342d] shadow-sm space-y-1.5">
      <div class="flex items-center gap-1.5 text-[12px] font-bold text-primary">
        <span class="material-symbols-outlined text-[15px]">${icon}</span>
        <span>${title}</span>
      </div>
      ${bodyHtml}
    </div>
  `;
}

function renderTextBlock(title, icon, rawValue, uiLang) {
  const value = resolveLocalized(rawValue, uiLang);
  if (!value || !value.trim()) return '';
  return createCard(title, icon, `<p class="text-[12px] text-on-surface leading-relaxed">${value}</p>`);
}

function renderPhrases(phrases, uiLang) {
  if (!Array.isArray(phrases) || phrases.length === 0) return '';
  const rows = phrases.map((item) => {
    if (typeof item === 'string') {
      return `<li class="text-[12px] text-on-surface leading-snug">• ${item}</li>`;
    }
    const meaning = resolveLocalized(item.meaning, uiLang);
    const note = resolveLocalized(item.note, uiLang);
    const noteHtml = note ? `<span class="text-[11px] text-on-surface-muted block mt-0.5">${note}</span>` : '';
    return `
      <li class="text-[12px] leading-snug">
        <span class="font-bold text-on-surface">${item.phrase || item.expr || ''}</span>
        ${meaning ? `<span class="text-on-surface-variant"> — ${meaning}</span>` : ''}
        ${noteHtml}
      </li>
    `;
  }).join('');
  return createCard(I18n.t('detailPhrasesTitle', '핵심 표현'), 'chat_bubble_outline', `<ul class="space-y-1.5">${rows}</ul>`);
}

function renderVerbForms(verbForms, uiLang, targetLang) {
  const list = Array.isArray(verbForms) ? verbForms : (verbForms ? [verbForms] : []);
  if (list.length === 0) return '';

  const cards = list.map((vf) => {
    const schema = detectFormSchema(vf, targetLang);
    const cells = schema
      .map(([k1, k2, labelKey]) => {
        const val = vf[k1] || (k2 ? vf[k2] : '');
        if (!val) return '';
        const label = labelKey.startsWith('form') ? I18n.t(labelKey, labelKey) : labelKey;
        return `
          <div class="px-2 py-1 rounded-lg bg-[#faf7f2] dark:bg-[#231e1a] border border-[#ebe5db] dark:border-[#3d342d]">
            <span class="block text-[10px] text-on-surface-muted">${label}</span>
            <span class="text-[12px] font-bold text-on-surface">${val}</span>
          </div>
        `;
      })
      .filter(Boolean)
      .join('');
    if (!cells) return '';
    const meaning = resolveLocalized(vf.meaning, uiLang);
    const header = meaning ? `<div class="text-[11px] font-medium text-on-surface-variant mb-1">${meaning}</div>` : '';
    return `${header}<div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">${cells}</div>`;
  }).filter(Boolean).join('<div class="my-2 border-t border-[#ede6d8] dark:border-[#3d342d]"></div>');

  return cards ? createCard(I18n.t('detailVerbsTitle', '동사 · 어미 변화'), 'spellcheck', cards) : '';
}

export const EnDetailRenderer = {
  clear() {
    const readingEl = document.getElementById('sentenceReadingText');
    if (readingEl) {
      readingEl.textContent = '';
      readingEl.classList.add('hidden');
    }
    const container = document.getElementById('enDetailContainer');
    if (!container) return;
    container.innerHTML = '';
    container.classList.add('hidden');
  },

  render(sentence, uiLang = 'ko', targetLang = 'en') {
    const readingEl = document.getElementById('sentenceReadingText');
    if (readingEl) {
      readingEl.textContent = '';
      readingEl.classList.add('hidden');
    }
    const container = document.getElementById('enDetailContainer');
    if (!container || !sentence) {
      this.clear();
      return;
    }

    const blocks = [
      renderTextBlock(I18n.t('detailPronunciationTitle', '발음 · 연음'), 'record_voice_over', sentence.pronunciation, uiLang),
      renderPhrases(sentence.phrases, uiLang),
      renderVerbForms(sentence.verbForms || sentence.forms, uiLang, targetLang),
      renderTextBlock(I18n.t('detailPatternTitle', '핵심 패턴'), 'pattern', sentence.pattern, uiLang),
      renderTextBlock(I18n.t('detailGrammarTitle', '문법 포인트'), 'menu_book', sentence.grammar, uiLang),
      renderTextBlock(I18n.t('detailNuanceTitle', '뉘앙스 · 활용'), 'lightbulb', sentence.nuance, uiLang)
    ].filter(Boolean);

    if (blocks.length === 0) {
      container.innerHTML = '';
      container.classList.add('hidden');
      return;
    }

    container.innerHTML = blocks.join('');
    container.classList.remove('hidden');
  }
};
