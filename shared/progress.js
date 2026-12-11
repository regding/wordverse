// 系列共享进度：所有小游戏的最佳分数与累计数据。

const DEFAULT = {
  games: 0,
  correct: 0,
  wrong: 0,
  best: {},
  plays: {},
  lastGame: null,
  updatedAt: 0,
};

function getStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function createProgress(storage = getStorage(), namespace = 'wordverse.v1') {
  const key = `${namespace}.progress`;

  const read = () => {
    try {
      const raw = storage?.getItem(key);
      if (!raw) return { ...DEFAULT, best: {}, plays: {} };
      const value = JSON.parse(raw);
      if (!value || typeof value !== 'object') return { ...DEFAULT, best: {}, plays: {} };
      return {
        ...DEFAULT,
        ...value,
        best: value.best && typeof value.best === 'object' ? value.best : {},
        plays: value.plays && typeof value.plays === 'object' ? value.plays : {},
      };
    } catch {
      return { ...DEFAULT, best: {}, plays: {} };
    }
  };

  const write = (value) => {
    try {
      storage?.setItem(key, JSON.stringify(value));
    } catch {
      // ignore
    }
  };

  return {
    key,
    get: read,
    getBest(gameId) {
      return Number(read().best[gameId]) || 0;
    },
    getPlays(gameId) {
      return Number(read().plays[gameId]) || 0;
    },
    accuracy() {
      const value = read();
      const total = value.correct + value.wrong;
      return total > 0 ? Math.round((value.correct / total) * 100) : 0;
    },
    record(gameId, { score = 0, correct = 0, wrong = 0, maxCombo = 0, won = false } = {}) {
      const value = read();
      const safeScore = Math.max(0, Math.round(Number(score) || 0));
      value.games += 1;
      value.correct += Math.max(0, Math.round(Number(correct) || 0));
      value.wrong += Math.max(0, Math.round(Number(wrong) || 0));
      value.best[gameId] = Math.max(Number(value.best[gameId]) || 0, safeScore);
      value.plays[gameId] = (Number(value.plays[gameId]) || 0) + 1;
      value.lastGame = gameId;
      value.updatedAt = Date.now();
      value.lastWon = Boolean(won);
      value.lastMaxCombo = Math.max(Number(value.lastMaxCombo) || 0, Number(maxCombo) || 0);
      write(value);
      return value;
    },
    reset() {
      try {
        storage?.removeItem(key);
      } catch {
        // ignore
      }
    },
  };
}
