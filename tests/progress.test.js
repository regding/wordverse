import test from 'node:test';
import assert from 'node:assert/strict';

import { createProgress } from '../shared/progress.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    dump: () => Object.fromEntries(map),
  };
}

test('系列进度默认值', () => {
  const progress = createProgress(memoryStorage());
  const value = progress.get();
  assert.equal(value.games, 0);
  assert.equal(value.correct, 0);
  assert.equal(value.wrong, 0);
  assert.deepEqual(value.best, {});
  assert.equal(progress.getBest('match'), 0);
  assert.equal(progress.accuracy(), 0);
});

test('记录对局会累计统计并保留每个游戏最高分', () => {
  const progress = createProgress(memoryStorage());
  progress.record('match', { score: 1200, correct: 8, wrong: 2, maxCombo: 5 });
  progress.record('snake', { score: 800, correct: 3, wrong: 1, maxCombo: 3 });
  progress.record('match', { score: 900, correct: 4, wrong: 0, maxCombo: 7 });

  const value = progress.get();
  assert.equal(value.games, 3);
  assert.equal(value.correct, 15);
  assert.equal(value.wrong, 3);
  assert.equal(value.best.match, 1200);
  assert.equal(value.best.snake, 800);
  assert.equal(progress.getPlays('match'), 2);
  assert.equal(progress.accuracy(), 83);
});

test('进度可隔离命名空间并可重置', () => {
  const storage = memoryStorage();
  const a = createProgress(storage, 'series.a');
  const b = createProgress(storage, 'series.b');
  a.record('duel', { score: 500 });
  assert.equal(a.getBest('duel'), 500);
  assert.equal(b.getBest('duel'), 0);
  a.reset();
  assert.equal(a.getBest('duel'), 0);
});

test('损坏数据安全降级', () => {
  const storage = memoryStorage({ 'wordverse.v1.progress': '{bad json' });
  const progress = createProgress(storage);
  assert.equal(progress.get().games, 0);
  assert.doesNotThrow(() => progress.record('bingo', { score: 10 }));
  assert.equal(progress.getBest('bingo'), 10);
});
