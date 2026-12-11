// 纯逻辑引擎：不依赖 DOM，可在 Node 中测试。

export const COMBO_STEP = 5;
export const MAX_MULTIPLIER = 4;
export const OPTION_COUNT = 4;
export const GOLDEN_EVERY = 7;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(list, rng = Math.random) {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function createDeck(words, rng = Math.random) {
  return shuffle(words, rng);
}

export function comboMultiplier(combo) {
  const safeCombo = Math.max(0, Number(combo) || 0);
  return Math.min(MAX_MULTIPLIER, 1 + Math.floor(safeCombo / COMBO_STEP) * 0.5);
}

export function scoreAnswer({ remaining = 0, duration = 1, combo = 0, golden = false }) {
  const safeDuration = Math.max(1, Number(duration) || 1);
  const safeRemaining = Math.max(0, Math.min(Number(remaining) || 0, safeDuration));
  const timeBonus = Math.round((safeRemaining / safeDuration) * 100);
  const multiplier = comboMultiplier(combo);
  const points = Math.round((100 + timeBonus) * multiplier * (golden ? 2 : 1));
  return { points, multiplier, timeBonus };
}

export function buildQuestion(word, pool, rng = Math.random) {
  if (!word || !word.zh) {
    throw new Error('buildQuestion requires a word with zh');
  }

  const seen = new Set([word.zh]);
  const distractors = [];

  for (const candidate of shuffle(pool, rng)) {
    if (distractors.length >= OPTION_COUNT - 1) break;
    if (!candidate || candidate.en === word.en) continue;
    if (seen.has(candidate.zh)) continue;
    seen.add(candidate.zh);
    distractors.push(candidate);
  }

  if (distractors.length < OPTION_COUNT - 1) {
    throw new Error('not enough unique distractor meanings in pool');
  }

  const options = shuffle([word, ...distractors], rng).map((item) => item.zh);
  return {
    word,
    options,
    answerIndex: options.indexOf(word.zh),
  };
}

export function isBossWave(wave) {
  return Number.isInteger(wave) && wave > 0 && wave % 5 === 0;
}

export function bossHp(wave) {
  return 5 + Math.floor(Math.max(1, wave) / 5) * 2;
}

export function questionDuration(wave, mode = 'campaign') {
  if (mode === 'sprint') return 9;
  if (mode === 'review') return 18;
  if (isBossWave(wave)) return 11;
  return Math.max(7.5, 14 - (Math.max(1, wave) - 1) * 0.6);
}

export function tierChoicesForWave(wave) {
  if (wave <= 3) return [1];
  if (wave <= 6) return [1, 2];
  if (wave <= 9) return [2];
  return [2, 3];
}

export function accuracy(correct, wrong) {
  const total = correct + wrong;
  if (total <= 0) return 0;
  return Math.round((correct / total) * 100);
}

export function formatScore(value) {
  return Math.max(0, Number(value) || 0).toLocaleString('en-US');
}

export function pickRandom(list, rng = Math.random) {
  if (!Array.isArray(list) || list.length === 0) return null;
  return list[Math.floor(rng() * list.length)];
}

export function buildWordQuestion(word, pool, rng = Math.random) {
  if (!word?.en) throw new Error('buildWordQuestion requires a word with en');
  const seen = new Set([word.en]);
  const distractors = [];
  for (const candidate of shuffle(pool, rng)) {
    if (distractors.length >= OPTION_COUNT - 1) break;
    if (!candidate || candidate.en === word.en) continue;
    if (seen.has(candidate.en)) continue;
    seen.add(candidate.en);
    distractors.push(candidate);
  }
  if (distractors.length < OPTION_COUNT - 1) {
    throw new Error('not enough unique English distractors in pool');
  }
  const options = shuffle([word, ...distractors], rng).map((item) => item.en);
  return { word, options, answerIndex: options.indexOf(word.en) };
}

export function scrambleWord(word, rng = Math.random) {
  const letters = [...String(word || '').toUpperCase()];
  if (letters.length < 2) return letters;
  let scrambled = shuffle(letters, rng);
  let attempts = 0;
  while (scrambled.join('') === letters.join('') && attempts < 8) {
    scrambled = shuffle(letters, rng);
    attempts += 1;
  }
  return scrambled;
}
