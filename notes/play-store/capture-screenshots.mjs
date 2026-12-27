// Play Store screenshot capture (1080x1920) + offline check.
// Needs playwright-core and Google Chrome. Not part of the app or its tests.
//   mkdir /tmp/cap && cd /tmp/cap && npm i playwright-core && cp <repo>/notes/play-store/capture-screenshots.mjs .
//   (serve the repo at http://localhost:8765/shadowcast/, e.g. a symlink + python3 -m http.server)
//   node capture-screenshots.mjs http://localhost:8765/shadowcast/ <outDir> <uiLang> <targetLang>
// Store sets used: en es (UI en, study es) · es en · ko ja
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const [base, out, ui = 'en', target = 'es'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({
  viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  locale: ui, serviceWorkers: 'allow'
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = async (name) => { await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${name}.png` }); console.log('shot', name); };
const click = async (sel) => { const el = page.locator(sel).first(); if (await el.isVisible().catch(() => false)) { await el.click(); return true; } return false; };

await page.goto(base, { waitUntil: 'networkidle' });

// 1. language onboarding: pick UI + target language
await page.waitForSelector('#langOnboardingModal', { state: 'visible', timeout: 5000 }).catch(() => {});
await click(`#onboardingUiLangGrid [data-lang="${ui}"], #onboardingUiLangGrid button:has-text("${ui === 'en' ? 'English' : ui === 'es' ? 'Español' : ui === 'ko' ? '한국어' : '日本語'}")`);
await click(`#onboardingTargetLangGrid [data-lang="${target}"], #onboardingTargetLangGrid button:has-text("${target === 'en' ? 'English' : target === 'es' ? 'Español' : target === 'ko' ? '한국어' : '日本語'}")`);
await shot('01-language-select');
await click('#startLangOnboardingBtn');
await page.waitForTimeout(500);
await click('#skipOnboardingDownloadBtn');
await click('#closeTutorialBtn');
await page.waitForTimeout(500);
await click('#closeTooltipBtn');

// 2. home / sentence card
await page.evaluate(() => window.scrollTo(0, 0));
await shot('02-home-sentence-card');

// 3. playback in progress
await click('#transportMainPlay');
await page.waitForTimeout(2200);
await shot('03-playing-audio');
await click('#transportMainPlay');

// 4. sentence list
const list = page.locator('#playlistContainer');
if (await list.count()) { await list.scrollIntoViewIfNeeded(); await shot('04-sentence-list'); }

// 5. progress
await page.evaluate(() => window.scrollTo(0, 0));
if (await click('#headerProgressBtn')) { await shot('05-progress'); await click('#closeProgressViewBtn'); }

// 6. settings (languages + offline pack)
if (await click('#headerSettingsBtn')) {
  await shot('06-settings-language');
  await click('#closeSettingsViewBtn');
}

// Offline check: SW must control the page, then reload with network off.
await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload({ waitUntil: 'load' });
const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
await ctx.setOffline(true);
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1200);
const offline = await page.evaluate(() => ({
  title: document.title,
  sentenceText: (document.querySelector('#playlistContainer')?.children.length) || 0,
  iconFont: document.fonts.check('20px "Material Symbols Outlined"')
}));
// language switch while offline: other language data must come from cache
const dataOk = await page.evaluate(async () => {
  const r = {};
  for (const l of ['es', 'en', 'ko', 'ja']) { try { r[l] = (await fetch(`./data/${l}/b2.json`)).ok; } catch { r[l] = false; } }
  try { r.privacy = (await fetch('./privacy.html')).ok; } catch { r.privacy = false; }
  try { r.terms = (await fetch('./terms.html')).ok; } catch { r.terms = false; }
  return r;
});
console.log(JSON.stringify({ controlled, offline, dataOk, errors: errors.slice(0, 5) }));
await browser.close();
