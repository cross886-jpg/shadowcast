import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getTokenReading, resolveLocalized } from '../js/en-detail.js';
import { detectDeviceLanguages } from '../js/lang.js';

const ROOT = process.cwd();
const UI_LANGS = ['ko', 'en', 'es', 'ja'];
const TARGET_LANGS = ['es', 'en', 'ja', 'ko'];
const DATA_FILES = ['a1_part1.json', 'a1_part2.json', 'a2.json', 'b1.json', 'b2.json'];

function loadJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8'));
}

// 1. Verify all 16 (4x4) language combinations
console.log('1) Verifying 16 (4x4) language combinations...');
const i18nByLang = Object.fromEntries(UI_LANGS.map((l) => [l, loadJson(`i18n/${l}.json`)]));
const dataByLang = Object.fromEntries(
  TARGET_LANGS.map((lang) => [
    lang,
    DATA_FILES.flatMap((f) => loadJson(`data/${lang}/${f}`)).sort((a, b) => (a.number || 0) - (b.number || 0))
  ])
);

for (const targetLang of TARGET_LANGS) {
  const sentences = dataByLang[targetLang];
  assert.equal(sentences.length, 440, `${targetLang} should have 440 sentences`);
  sentences.forEach((s, idx) => {
    assert.equal(s.number, idx + 1, `${targetLang} order mismatch at index ${idx}`);
  });

  for (const uiLang of UI_LANGS) {
    for (const s of sentences) {
      const targetText = s[targetLang] || s.target || s.es || '';
      assert.ok(targetText.trim().length > 0, `Empty target text in ${targetLang} ${s.id}`);

      const meaningText = s.translations?.[uiLang] || s[uiLang] || s.ko || '';
      assert.ok(meaningText.trim().length > 0, `Empty meaning for ${uiLang} in ${targetLang} ${s.id}`);

      for (const v of s.vocab || []) {
        const vm = resolveLocalized(v.meaning, uiLang);
        assert.ok(vm && vm.trim().length > 0, `Empty vocab meaning for ${uiLang} in ${targetLang} ${s.id} (${v.word})`);
      }
    }
  }
}
console.log('   PASS: All 16 combinations (440 sentences each) verified.');

// 2. Verify level button active CSS sync in ko & ja UI modes
console.log('2) Verifying level chip active CSS sync for ko & ja...');
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const appJs = fs.readFileSync(path.join(ROOT, 'js/app.js'), 'utf8');
const uiRenderJs = fs.readFileSync(path.join(ROOT, 'js/ui-render.js'), 'utf8');

for (const lvl of ['all', 'a1', 'a2', 'b1', 'b2']) {
  assert.ok(indexHtml.includes(`data-level="${lvl}"`), `Missing level chip data-level="${lvl}" in index.html`);
}
assert.ok(
  appJs.includes('UIRenderer.updateLevelChipsUI(appState.currentLevel);'),
  'syncScopeUI must pass appState.currentLevel directly to updateLevelChipsUI'
);
assert.ok(
  uiRenderJs.includes("isActive ? 'bg-primary text-on-primary font-semibold shadow-sm' : 'bg-surface-container text-on-surface-variant'"),
  'updateLevelChipsUI must apply bg-primary text-on-primary to active chip'
);
for (const uiLang of ['ko', 'ja']) {
  assert.ok(i18nByLang[uiLang].allLevels && !/[가-힣]/.test(uiLang === 'ja' ? i18nByLang.ja.allLevels : ''), `Valid allLevels for ${uiLang}`);
}
console.log('   PASS: Level chip active CSS & state sync verified.');

// 3. Verify Japanese <ruby><rt> furigana generation & hidden reading/romaji line
console.log('3) Verifying Japanese kanji <ruby><rt> furigana & hidden romaji line...');
const kanjiRe = /[\u4e00-\u9faf\u3400-\u4dbf々]/;
let rubyCount = 0;
let nonKanjiRtCount = 0;
for (const s of dataByLang.ja) {
  assert.ok(Array.isArray(s.tokens) && s.tokens.length > 0, `Missing tokens in ${s.id}`);
  for (const tok of s.tokens) {
    const reading = getTokenReading(tok, s.vocab || []);
    if (kanjiRe.test(tok)) {
      if (reading) rubyCount++;
    } else if (reading) {
      nonKanjiRtCount++;
    }
  }
}
assert.ok(rubyCount > 500, `Expected >500 kanji ruby tokens, got ${rubyCount}`);
assert.equal(nonKanjiRtCount, 0, 'Non-kanji tokens must not receive <rt> reading');
assert.equal(getTokenReading('アドバイス', [{ word: 'アドバイス', reading: 'あどばいす' }]), '', 'Pure katakana must not receive <rt>');
assert.ok(indexHtml.includes('min-h-[264px] h-auto') && !indexHtml.includes(' h-[136px]'), 'Main card must auto-expand without fixed height clipping');

const enDetailJs = fs.readFileSync(path.join(ROOT, 'js/en-detail.js'), 'utf8');
assert.ok(!enDetailJs.includes('renderReading('), 'renderReading must be removed so romaji/hiragana line stays hidden');
assert.ok(uiRenderJs.includes("document.createElement('ruby')"), 'UIRenderer must render <ruby> for kanji tokens');
console.log(`   PASS: ${rubyCount} kanji tokens mapped to <ruby><rt>, 0 non-kanji <rt>, romaji line hidden.`);

// 4. Verify zero leaked Korean hardcoded strings in non-Korean UI modes (en, es, ja)
console.log('4) Verifying zero Korean leakage in en, es, ja UI modes...');
const jsFiles = fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js'));
const forbiddenUiKeys = ['statusWaiting', 'overallProgressRate', 'viewDetail', 'defaultRepeatLabel', 'waitMultiplierLabel', 'baseSpeedLabel'];
for (const uiLang of ['en', 'es', 'ja']) {
  const dict = i18nByLang[uiLang];
  for (const key of forbiddenUiKeys) {
    assert.ok(dict[key], `Missing key ${key} in i18n/${uiLang}.json`);
    assert.ok(!/[가-힣]/.test(dict[key]), `Korean character leaked in i18n/${uiLang}.json[${key}]: ${dict[key]}`);
  }
}

// Verify no Korean leaked into any en/es/ja string value (keys may be Korean).
const koreanAllowedKeys = new Set(['formHaeyo', 'formHapsyo']); // 한국어 어미 표기는 학습용으로 유지
for (const uiLang of ['en', 'es', 'ja']) {
  const dict = i18nByLang[uiLang];
  const offenders = [];
  const walk = (value, keyPath) => {
    if (typeof value === 'string') {
      if (/[\uac00-\ud7a3]/.test(value) && !koreanAllowedKeys.has(keyPath)) offenders.push(`${keyPath}=${value}`);
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) walk(v, k);
    }
  };
  for (const [k, v] of Object.entries(dict)) walk(v, k);
  assert.deepEqual(offenders, [], `Korean text leaked in i18n/${uiLang}.json: ${offenders.slice(0, 5).join(', ')}`);
}

// Verify every icon that HTML/JS can put into an icon span exists in the bundled subset.
const iconManifest = new Set(loadJson('fonts/icons.json'));
const iconSources = { 'index.html': indexHtml, ...Object.fromEntries(jsFiles.map((f) => [`js/${f}`, fs.readFileSync(path.join(ROOT, 'js', f), 'utf8')])) };
const usedIcons = new Set();
for (const src of Object.values(iconSources)) {
  for (const m of src.matchAll(/material-symbols-outlined[^>]*>\s*([a-z0-9_]+)\s*</g)) usedIcons.add(m[1]);
  for (const m of src.matchAll(/icon:\s*'([a-z0-9_]+)'/g)) usedIcons.add(m[1]);
}
// 동적으로 갈아 끼우는 아이콘들: 폰트 서브셋에서 빠지면 글자(PAUSE/MIC)로 보인다.
const dynamicIcons = ['pause', 'play_arrow', 'mic', 'volume_up', 'headphones', 'expand_more', 'expand_less'];
for (const name of dynamicIcons) usedIcons.add(name);
const missingIcons = [...usedIcons].filter((name) => !iconManifest.has(name));
assert.deepEqual(missingIcons, [], `Icon(s) missing from fonts/icons.json — regenerate the woff2 subset: ${missingIcons.join(', ')}`);
assert.ok(fs.statSync(path.join(ROOT, 'fonts/material-symbols-outlined.woff2')).size > 20000, 'icon woff2 subset looks truncated');

// Verify all JS files are <= 500 lines
for (const f of jsFiles) {
  const lines = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8').split('\n').length - 1;
  assert.ok(lines <= 500, `js/${f} exceeds 500 lines (${lines})`);
}
console.log('   PASS: Zero Korean leakage in en/es/ja UI keys and all JS files <= 500 lines.');

// 5. Verify device language auto-detection & compact 4-column settings UI
console.log('5) Verifying device language auto-detection & compact language UI...');
assert.deepEqual(detectDeviceLanguages({ languages: ['ko-KR', 'en-US'], language: 'ko-KR' }), { uiLang: 'ko', targetLang: 'es' });
assert.deepEqual(detectDeviceLanguages({ languages: ['ja-JP'], language: 'ja-JP' }), { uiLang: 'ja', targetLang: 'en' });
assert.deepEqual(detectDeviceLanguages({ languages: ['es-ES'], language: 'es-ES' }), { uiLang: 'es', targetLang: 'en' });
assert.deepEqual(detectDeviceLanguages({ languages: ['en-US'], language: 'en-US' }), { uiLang: 'en', targetLang: 'es' });
assert.deepEqual(detectDeviceLanguages({ languages: ['fr-FR'], language: 'fr-FR' }), { uiLang: 'en', targetLang: 'es' });
assert.deepEqual(detectDeviceLanguages({ language: 'de-DE' }), { uiLang: 'en', targetLang: 'es' });
assert.ok(indexHtml.includes('id="settingsUiLangGrid" class="grid grid-cols-4 gap-1"'), 'Settings UI language grid must be 4-column compact row');
assert.ok(indexHtml.includes('id="settingsTargetLangGrid" class="grid grid-cols-4 gap-1"'), 'Settings target language grid must be 4-column compact row');
assert.ok(!indexHtml.includes('data-i18n="targetLangHint"'), 'Redundant targetLangHint text should be removed');
const langJs = fs.readFileSync(path.join(ROOT, 'js/lang.js'), 'utf8');
assert.ok(langJs.includes('opacity-40 pointer-events-none'), 'Disabled language button must use opacity-40 pointer-events-none');
console.log('   PASS: Device language detection & compact 4-col UI verified.');

// 6. Verify brand renewal (mimi Loop) & icon files
console.log('6) Verifying brand renewal (mimi Loop) & icons...');
const manifest = loadJson('manifest.json');
assert.equal(manifest.short_name, 'mimi Loop', 'manifest.json short_name must be "mimi Loop"');
assert.ok(manifest.name.includes('mimi Loop'), 'manifest.json name must include "mimi Loop"');
assert.ok(indexHtml.includes('<title>mimi Loop'), 'index.html title must start with "mimi Loop"');
assert.ok(!indexHtml.includes('Mimiloop'), 'index.html must not keep the old joined spelling Mimiloop');
assert.ok(!indexHtml.includes('Shadow Cast'), 'index.html must not contain legacy Shadow Cast brand');
for (const uiLang of UI_LANGS) {
  assert.equal(i18nByLang[uiLang].appTitle, 'mimi Loop', `i18n/${uiLang}.json appTitle must be "mimi Loop"`);
  assert.ok(i18nByLang[uiLang].guideModalTitle.includes('mimi Loop'), `i18n/${uiLang}.json guideModalTitle must include "mimi Loop"`);
}
for (const iconFile of ['icons/logo.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png']) {
  assert.ok(fs.existsSync(path.join(ROOT, iconFile)) && fs.statSync(path.join(ROOT, iconFile)).size > 0, `Missing icon ${iconFile}`);
}
const storageJs = fs.readFileSync(path.join(ROOT, 'js/storage.js'), 'utf8');
const settingsJs = fs.readFileSync(path.join(ROOT, 'js/settings.js'), 'utf8');
assert.ok(storageJs.includes("name: 'Mimi'"), 'Default profile name in storage.js must be Mimi');
assert.ok(settingsJs.includes("DEFAULT_AVATAR_SRC = './icons/logo.png'"), 'Default avatar in settings.js must use ./icons/logo.png');
assert.ok(indexHtml.includes('id="settingsProfileName" class="text-[15px] font-bold text-on-surface truncate">Mimi</span>'), 'index.html default profile name must be Mimi');
assert.ok(indexHtml.includes('id="settingsAvatarPhoto" src="./icons/logo.png"'), 'index.html default avatar must be ./icons/logo.png');
for (const uiLang of UI_LANGS) {
  assert.equal(i18nByLang[uiLang].defaultAvatar, 'Mimi', `i18n/${uiLang}.json defaultAvatar must be Mimi`);
}
console.log('   PASS: "mimi Loop" branding, default profile (Mimi + icons/logo.png), and all 4 PWA icons verified.');

// 7. Verify offline shell (local vendor/fonts), 4-language precache, and single-voice audio
console.log('7) Verifying offline shell, 4-language precache, and female-only audio...');
for (const asset of ['vendor/tailwindcss.js', 'fonts/inter-latin.woff2', 'fonts/material-symbols-outlined.woff2', 'privacy.html']) {
  assert.ok(fs.existsSync(path.join(ROOT, asset)) && fs.statSync(path.join(ROOT, asset)).size > 0, `Missing offline asset ${asset}`);
}
for (const cdn of ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.tailwindcss.com']) {
  assert.ok(!indexHtml.includes(cdn), `index.html must not reference ${cdn}`);
}
const styleCss = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
assert.ok(styleCss.includes("url('../fonts/inter-latin.woff2')"), 'style.css must declare the local Inter @font-face');
assert.ok(styleCss.includes("url('../fonts/material-symbols-outlined.woff2')"), 'style.css must declare the local icon @font-face');

const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
assert.ok(swJs.includes("cache: 'reload'"), 'sw.js install must fetch assets with cache: reload');
assert.ok(swJs.includes("endsWith('.mp3') || e.request.destination === 'audio'"), 'sw.js fetch must bypass audio requests');
assert.ok(swJs.includes('./i18n/${lang}.json') && swJs.includes('./data/${lang}/${file}'), 'sw.js must precache i18n and data files for all languages');
for (const lang of TARGET_LANGS) {
  assert.ok(swJs.includes(`'${lang}'`), `sw.js LANGS must include ${lang}`);
}
for (const file of DATA_FILES) {
  assert.ok(swJs.includes(`'${file}'`), `sw.js DATA_FILES must include ${file}`);
}

for (const lang of TARGET_LANGS) {
  for (const s of dataByLang[lang]) {
    assert.ok(!s.audioUrl.male, `${lang} ${s.id} still has a male audio url`);
    assert.ok(fs.existsSync(path.join(ROOT, s.audioUrl.female)), `Missing audio ${s.audioUrl.female}`);
  }
  assert.ok(!fs.existsSync(path.join(ROOT, `audio/${lang}/male`)), `audio/${lang}/male must be removed`);
}
console.log('   PASS: Local vendor/fonts restored, 4-language precache, female-only audio verified.');
console.log('ALL VERIFICATION CHECKS PASSED!');
