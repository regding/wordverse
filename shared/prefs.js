// 系列共享偏好：音效开关在所有游戏之间保持一致。

const DEFAULT = { muted: false };

function getStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function createPrefs(storage = getStorage(), namespace = 'wordverse.v1') {
  const key = `${namespace}.prefs`;

  const read = () => {
    try {
      const raw = storage?.getItem(key);
      const value = raw ? JSON.parse(raw) : null;
      return { ...DEFAULT, ...(value && typeof value === 'object' ? value : {}) };
    } catch {
      return { ...DEFAULT };
    }
  };

  return {
    key,
    get: read,
    setMuted(muted) {
      const next = { ...read(), muted: Boolean(muted) };
      try {
        storage?.setItem(key, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    },
  };
}
