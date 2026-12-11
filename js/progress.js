// Progress View module: Displays overall progress, CEFR level breakdown, topic breakdown, and triggers study filters.
import { Storage } from './storage.js';
import { DataLoader } from './data-loader.js';
import { I18n } from './i18n.js';

let progressCallbacks = {
  onSelectFilter: () => {},
  onSelectLevel: () => {},
  onSelectCategory: () => {}
};

let currentTopicLevel = 'all';

export const ProgressView = {
  viewElement: null,

  init(callbacks) {
    progressCallbacks = { ...progressCallbacks, ...callbacks };
    this.viewElement = document.getElementById('progressView');
    this.bindEvents();
  },

  open() {
    this.render();
    this.viewElement.classList.remove('hidden');
    window.scrollTo(0, 0);
  },

  close() {
    this.viewElement.classList.add('hidden');
  },

  render() {
    const allSentences = DataLoader.getAll();
    const totalCount = allSentences.length;
    const completedList = Storage.getCompleted();
    const completedSet = new Set(completedList);
    const bookmarksList = Storage.getBookmarks();
    const completedCount = completedSet.size;
    const uncompletedCount = Math.max(0, totalCount - completedCount);
    const bookmarkCount = bookmarksList.length;
    const totalPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
    const streak = Storage.getStreak();

    // 1. Streak Badge
    const streakElem = document.getElementById('progressStreakText');
    if (streakElem) streakElem.textContent = I18n.t('streakFormat', '연속 {n}일', { n: streak });

    // 2. Summary Card
    const pctElem = document.getElementById('progressTotalPct');
    if (pctElem) pctElem.textContent = `${totalPct}%`;

    const doneNumElem = document.getElementById('progressCompletedNum');
    if (doneNumElem) doneNumElem.textContent = completedCount;

    const totalNumElem = document.getElementById('progressTotalNum');
    if (totalNumElem) totalNumElem.textContent = `/ ${totalCount} ${I18n.t('sentencesUnit', '문장')}`;

    const progressBar = document.getElementById('progressOverallBar');
    if (progressBar) progressBar.style.width = `${totalPct}%`;

    const unit = I18n.t('itemsUnit', '');
    const subDoneElem = document.getElementById('progressSubDoneCount');
    if (subDoneElem) subDoneElem.textContent = `${completedCount}${unit}`;

    const subUndoneElem = document.getElementById('progressSubUndoneCount');
    if (subUndoneElem) subUndoneElem.textContent = `${uncompletedCount}${unit}`;

    const subBookmarkElem = document.getElementById('progressSubBookmarkCount');
    if (subBookmarkElem) subBookmarkElem.textContent = `${bookmarkCount}${unit}`;

    // 3. CEFR Level Breakdown
    this.renderLevelBreakdown(allSentences, completedSet);

    // 4. Topic Progress List
    this.renderTopicList(allSentences, completedSet);
  },

  renderLevelBreakdown(allSentences, completedSet) {
    const container = document.getElementById('progressLevelList');
    if (!container) return;

    const levels = [
      { key: 'a1', label: 'A1', sub: I18n.t('levelSubA1', '기초 (Principiante)'), color: '#6B8E78', bgLight: '#EDF3EF' },
      { key: 'a2', label: 'A2', sub: I18n.t('levelSubA2', '초급 (Básico)'), color: '#C86D51', bgLight: '#FDF0EC' },
      { key: 'b1', label: 'B1', sub: I18n.t('levelSubB1', '중급 (Intermedio)'), color: '#A0988E', bgLight: '#EFE9DF' },
      { key: 'b2', label: 'B2', sub: I18n.t('levelSubB2', '고급 (Avanzado)'), color: '#A0988E', bgLight: '#EFE9DF' }
    ];

    container.innerHTML = levels.map((lvl) => {
      const items = allSentences.filter((s) => s.level.toLowerCase() === lvl.key);
      const total = items.length;
      const done = items.filter((s) => completedSet.has(s.id)).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      const isZero = done === 0;

      return `
        <div class="p-2.5 rounded-xl bg-surface-container-low dark:bg-[#2b241f] border border-[#e6dfd3] dark:border-[#3d342d] hover:border-primary/50 cursor-pointer transition-all active:scale-[0.99] select-none progress-level-row" data-level="${lvl.key}">
          <div class="flex items-center justify-between mb-1.5">
            <div class="flex items-center gap-2 ${isZero ? 'opacity-80' : ''}">
              <span class="px-2 py-0.5 rounded-md text-white text-[11px] font-bold tracking-tight" style="background-color: ${lvl.color}">${lvl.label}</span>
              <span class="text-xs font-semibold text-on-surface">${lvl.sub}</span>
            </div>
            <div class="flex items-center gap-2">
              <div class="flex items-center gap-1.5">
                <span class="text-xs font-bold text-on-surface">${done} <span class="text-on-surface-variant font-normal">/ ${total}</span></span>
                <span class="text-[11px] font-semibold px-1.5 py-0.5 rounded" style="color: ${lvl.color}; background-color: ${lvl.bgLight}">${pct}%</span>
              </div>
              <span class="material-symbols-outlined text-[16px] text-on-surface-variant shrink-0">chevron_right</span>
            </div>
          </div>
          <div class="w-full h-1.5 rounded-full bg-surface-container dark:bg-[#332b25] overflow-hidden">
            <div class="h-full rounded-full transition-all duration-300" style="width: ${pct}%; background-color: ${lvl.color}"></div>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.progress-level-row').forEach((row) => {
      row.addEventListener('click', () => {
        const level = row.dataset.level;
        this.close();
        progressCallbacks.onSelectLevel(level);
      });
    });
  },

  renderTopicList(allSentences, completedSet) {
    const container = document.getElementById('progressTopicItems');
    if (!container) return;

    let targetSentences = currentTopicLevel === 'all'
      ? allSentences
      : allSentences.filter((s) => s.level.toLowerCase() === currentTopicLevel);

    const catMap = new Map();
    for (const item of targetSentences) {
      const cat = item.category || I18n.t('otherCategory', '기타');
      if (!catMap.has(cat)) catMap.set(cat, []);
      catMap.get(cat).push(item);
    }

    const levelColorMap = {
      a1: '#6B8E78',
      a2: '#C86D51',
      b1: '#A0988E',
      b2: '#A0988E'
    };

    container.innerHTML = Array.from(catMap.entries()).map(([catName, items]) => {
      const total = items.length;
      const done = items.filter((s) => completedSet.has(s.id)).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      const representativeLevel = items[0]?.level?.toLowerCase() || 'a1';
      const color = levelColorMap[representativeLevel] || '#C86D51';

      return `
        <div class="py-3 cursor-pointer group hover:bg-surface-container/30 px-2 -mx-2 rounded-lg transition-colors select-none progress-topic-row" data-category="${catName}" data-level="${currentTopicLevel !== 'all' ? currentTopicLevel : representativeLevel}">
          <div class="flex items-center justify-between mb-1.5">
            <div class="flex items-center gap-2 min-w-0 pr-2">
              <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background-color: ${color}"></span>
              <span class="text-xs font-semibold text-on-surface group-hover:text-primary transition-colors truncate">${I18n.tCategory(catName)}</span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="text-xs font-semibold text-on-surface">${done} <span class="text-on-surface-variant font-normal">/ ${total}</span></span>
              <span class="text-[11px] font-bold" style="color: ${color}">${pct}%</span>
              <span class="material-symbols-outlined text-[16px] text-on-surface-variant shrink-0 group-hover:text-primary transition-colors">chevron_right</span>
            </div>
          </div>
          <div class="w-full h-1.5 rounded-full bg-surface-container dark:bg-[#332b25] overflow-hidden">
            <div class="h-full rounded-full transition-all duration-300" style="width: ${pct}%; background-color: ${color}"></div>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('.progress-topic-row').forEach((row) => {
      row.addEventListener('click', () => {
        const cat = row.dataset.category;
        const lvl = row.dataset.level;
        this.close();
        progressCallbacks.onSelectCategory(cat, lvl);
      });
    });
  },

  bindEvents() {
    // Back button
    document.getElementById('closeProgressViewBtn')?.addEventListener('click', () => {
      this.close();
    });

    // Sub stat filter buttons: completed, uncompleted, bookmarks
    document.getElementById('progressFilterDoneBtn')?.addEventListener('click', () => {
      this.close();
      progressCallbacks.onSelectFilter('completed');
    });

    document.getElementById('progressFilterUndoneBtn')?.addEventListener('click', () => {
      this.close();
      progressCallbacks.onSelectFilter('uncompleted');
    });

    document.getElementById('progressFilterBookmarkBtn')?.addEventListener('click', () => {
      this.close();
      progressCallbacks.onSelectFilter('bookmarks');
    });

    // Topic level filter pills
    document.querySelectorAll('.progress-topic-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        currentTopicLevel = btn.dataset.level;
        document.querySelectorAll('.progress-topic-pill').forEach((b) => {
          const isActive = b.dataset.level === currentTopicLevel;
          b.className = `progress-topic-pill w-full text-center flex items-center justify-center py-1 rounded-full text-xs transition-all ${
            isActive
              ? 'font-bold bg-primary text-on-primary shadow-xs'
              : 'font-semibold bg-surface-container-low dark:bg-[#2b241f] text-on-surface border border-[#e6dfd3] dark:border-[#3d342d] hover:bg-surface-container active:scale-95'
          }`;
        });
        const allSentences = DataLoader.getAll();
        const completedSet = new Set(Storage.getCompleted());
        this.renderTopicList(allSentences, completedSet);
      });
    });
  }
};
