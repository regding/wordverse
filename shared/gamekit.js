// 小游戏通用工具：进度、音效、错词本、提示与单词池。

import { createAudio } from './audio.js';
import { createProgress } from './progress.js';
import { createPrefs } from './prefs.js';
import { createStore } from './storage.js';
import { WORDS, WORDS_BY_TIER, WORD_COUNT } from './words.js';
import { pickRandom, shuffle } from './engine.js';

export { WORDS, WORDS_BY_TIER, WORD_COUNT, shuffle, pickRandom };

export function getStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function wordPool(tiers = [1, 2, 3]) {
  return tiers.flatMap((tier) => WORDS_BY_TIER[tier] || []);
}

export function createGameKit(gameId) {
  const storage = getStorage();
  const progress = createProgress(storage);
  const prefs = createPrefs(storage);
  const audio = createAudio(prefs.get().muted);
  const mistakes = createStore(storage); // 与 Wordfall 共用错词本
  let toastTimer = null;

  function toast(message, duration = 2000) {
    const el = document.getElementById('toast');
    if (!el) return;
    clearTimeout(toastTimer);
    el.textContent = message;
    el.classList.add('show');
    toastTimer = setTimeout(() => el.classList.remove('show'), duration);
  }

  function speak(text) {
    if (!text || !('speechSynthesis' in window)) return;
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = 0.88;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch {
      // ignore
    }
  }

  function mountSound(button) {
    if (!button) return;
    const paint = () => {
      const muted = audio.isMuted();
      button.textContent = muted ? '🔇' : '🔊';
      button.setAttribute('aria-label', muted ? '开启音效' : '静音');
    };
    button.addEventListener('click', () => {
      audio.unlock();
      const muted = audio.toggle();
      prefs.setMuted(muted);
      paint();
      if (!muted) audio.click();
    });
    paint();
    return paint;
  }

  return {
    gameId,
    progress,
    prefs,
    audio,
    mistakes,
    toast,
    speak,
    mountSound,
    best() {
      return progress.getBest(gameId);
    },
    plays() {
      return progress.getPlays(gameId);
    },
    addMistake(word) {
      mistakes.addMistake(word);
    },
    record(result) {
      return progress.record(gameId, result);
    },
    pool(tiers = [1, 2, 3]) {
      return wordPool(tiers);
    },
    pick(tiers = [1, 2, 3]) {
      return pickRandom(wordPool(tiers));
    },
    shuffle(list) {
      return shuffle(list);
    },
    formatScore(value) {
      return Math.max(0, Number(value) || 0).toLocaleString('en-US');
    },
  };
}
