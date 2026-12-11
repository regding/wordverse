// localStorage 安全封装：坏数据、隐私模式、配额不足都不会让游戏崩溃。

export const DEFAULT_SETTINGS = { muted: false };
export const DEFAULT_RECORDS = {
  campaign: { bestScore: 0, bestWave: 0 },
  sprint: { bestScore: 0, bestCombo: 0 },
  review: { cleared: 0 },
};
export const DEFAULT_STATS = { correct: 0, wrong: 0, games: 0, maxCombo: 0 };

function mergeRecords(raw) {
  const value = raw && typeof raw === 'object' ? raw : {};
  return {
    campaign: { ...DEFAULT_RECORDS.campaign, ...(value.campaign || {}) },
    sprint: { ...DEFAULT_RECORDS.sprint, ...(value.sprint || {}) },
    review: { ...DEFAULT_RECORDS.review, ...(value.review || {}) },
  };
}

function mergeStats(raw) {
  const value = raw && typeof raw === 'object' ? raw : {};
  return {
    correct: Number(value.correct) || 0,
    wrong: Number(value.wrong) || 0,
    games: Number(value.games) || 0,
    maxCombo: Number(value.maxCombo) || 0,
  };
}

export function createStore(storage = globalThis.localStorage, namespace = 'wordfall.v1') {
  const keys = {
    settings: `${namespace}.settings`,
    records: `${namespace}.records`,
    mistakes: `${namespace}.mistakes`,
    stats: `${namespace}.stats`,
  };

  const safeGet = (key) => {
    try {
      return storage ? storage.getItem(key) : null;
    } catch {
      return null;
    }
  };

  const safeSet = (key, value) => {
    try {
      storage?.setItem(key, value);
    } catch {
      // 隐私模式或配额不足：静默降级为内存态。
    }
  };

  const safeRemove = (key) => {
    try {
      storage?.removeItem(key);
    } catch {
      // ignore
    }
  };

  const read = (key, fallback) => {
    const raw = safeGet(key);
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  };

  const write = (key, value) => {
    try {
      safeSet(key, JSON.stringify(value));
    } catch {
      // ignore
    }
  };

  const store = {
    namespace,

    getSettings() {
      const raw = read(keys.settings, {});
      return { ...DEFAULT_SETTINGS, ...(raw && typeof raw === 'object' ? raw : {}) };
    },

    saveSettings(patch) {
      const next = { ...store.getSettings(), ...patch };
      write(keys.settings, next);
      return next;
    },

    getRecords() {
      return mergeRecords(read(keys.records, {}));
    },

    saveRecords(patch) {
      const current = store.getRecords();
      const next = {
        campaign: { ...current.campaign, ...(patch.campaign || {}) },
        sprint: { ...current.sprint, ...(patch.sprint || {}) },
        review: { ...current.review, ...(patch.review || {}) },
      };
      write(keys.records, next);
      return next;
    },

    getStats() {
      return mergeStats(read(keys.stats, {}));
    },

    saveStats(value) {
      const next = mergeStats(value);
      write(keys.stats, next);
      return next;
    },

    addStats(patch = {}) {
      const current = store.getStats();
      const next = {
        correct: current.correct + (Number(patch.correct) || 0),
        wrong: current.wrong + (Number(patch.wrong) || 0),
        games: current.games + (Number(patch.games) || 0),
        maxCombo: Math.max(current.maxCombo, Number(patch.maxCombo) || 0),
      };
      write(keys.stats, next);
      return next;
    },

    getMistakes() {
      const raw = read(keys.mistakes, {});
      if (!raw || typeof raw !== 'object') return [];
      return Object.values(raw)
        .filter((item) => item && typeof item.en === 'string' && typeof item.zh === 'string')
        .sort((a, b) => (b.count || 0) - (a.count || 0) || (b.lastAt || 0) - (a.lastAt || 0));
    },

    getMistakeCount() {
      return store.getMistakes().length;
    },

    addMistake(word, now = Date.now()) {
      if (!word?.en || !word?.zh) return store.getMistakes();
      const raw = read(keys.mistakes, {});
      const mistakes = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      const previous = mistakes[word.en];
      mistakes[word.en] = {
        en: word.en,
        zh: word.zh,
        tier: word.tier || 1,
        count: (previous?.count || 0) + 1,
        lastAt: now,
      };
      write(keys.mistakes, mistakes);
      return store.getMistakes();
    },

    removeMistake(en) {
      const raw = read(keys.mistakes, {});
      const mistakes = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      if (Object.prototype.hasOwnProperty.call(mistakes, en)) {
        delete mistakes[en];
        write(keys.mistakes, mistakes);
      }
      return store.getMistakes();
    },

    clearMistakes() {
      write(keys.mistakes, {});
      return [];
    },

    resetAll() {
      Object.values(keys).forEach(safeRemove);
    },

    keys,
  };

  return store;
}
