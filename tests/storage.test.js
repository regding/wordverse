import test from 'node:test';
import assert from 'node:assert/strict';

import { createStore } from '../shared/storage.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    clear: () => map.clear(),
    dump: () => Object.fromEntries(map),
  };
}

test('默认设置、成绩、统计与错词本', () => {
  const store = createStore(memoryStorage());
  assert.deepEqual(store.getSettings(), { muted: false });
  assert.deepEqual(store.getRecords(), {
    campaign: { bestScore: 0, bestWave: 0 },
    sprint: { bestScore: 0, bestCombo: 0 },
    review: { cleared: 0 },
  });
  assert.deepEqual(store.getStats(), { correct: 0, wrong: 0, games: 0, maxCombo: 0 });
  assert.deepEqual(store.getMistakes(), []);
  assert.equal(store.getMistakeCount(), 0);
});

test('错词写入、累加、排序与删除', () => {
  const store = createStore(memoryStorage());
  store.addMistake({ en: 'abandon', zh: '放弃', tier: 1 }, 1000);
  store.addMistake({ en: 'abandon', zh: '放弃', tier: 1 }, 2000);
  store.addMistake({ en: 'crucial', zh: '关键的', tier: 2 }, 1500);

  const mistakes = store.getMistakes();
  assert.equal(mistakes.length, 2);
  assert.equal(mistakes[0].en, 'abandon');
  assert.equal(mistakes[0].count, 2);
  assert.equal(mistakes[1].zh, '关键的');
  assert.equal(store.getMistakeCount(), 2);

  store.removeMistake('abandon');
  assert.deepEqual(store.getMistakes().map((item) => item.en), ['crucial']);
  store.clearMistakes();
  assert.equal(store.getMistakeCount(), 0);
});

test('成绩与统计支持部分合并', () => {
  const store = createStore(memoryStorage());
  store.saveRecords({ campaign: { bestScore: 1200 } });
  const records = store.getRecords();
  assert.equal(records.campaign.bestScore, 1200);
  assert.equal(records.campaign.bestWave, 0);
  assert.equal(records.sprint.bestScore, 0);

  store.addStats({ correct: 3, wrong: 1, games: 1, maxCombo: 4 });
  store.addStats({ correct: 2, wrong: 0, games: 1, maxCombo: 7 });
  assert.deepEqual(store.getStats(), { correct: 5, wrong: 1, games: 2, maxCombo: 7 });
});

test('设置可持久化，并且覆盖默认值', () => {
  const storage = memoryStorage();
  const store = createStore(storage);
  store.saveSettings({ muted: true });
  assert.deepEqual(store.getSettings(), { muted: true });
  assert.ok(storage.dump()['wordfall.v1.settings']);
});

test('损坏的 JSON 安全降级', () => {
  const store = createStore(
    memoryStorage({
      'wordfall.v1.settings': '{not json',
      'wordfall.v1.records': 'null',
      'wordfall.v1.mistakes': '[]',
      'wordfall.v1.stats': '"oops"',
    }),
  );
  assert.deepEqual(store.getSettings(), { muted: false });
  assert.equal(store.getRecords().campaign.bestScore, 0);
  assert.deepEqual(store.getMistakes(), []);
  assert.equal(store.getStats().games, 0);
});

test('localStorage 抛错时读写都不崩溃', () => {
  const broken = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
    removeItem() {
      throw new Error('blocked');
    },
  };
  const store = createStore(broken);
  assert.deepEqual(store.getSettings(), { muted: false });
  assert.doesNotThrow(() => store.saveSettings({ muted: true }));
  assert.doesNotThrow(() => store.addMistake({ en: 'calm', zh: '平静的', tier: 1 }));
  assert.doesNotThrow(() => store.resetAll());
});

test('resetAll 只清理自己的命名空间', () => {
  const storage = memoryStorage({ other: 'keep' });
  const store = createStore(storage);
  store.saveSettings({ muted: true });
  store.addMistake({ en: 'calm', zh: '平静的', tier: 1 });
  store.resetAll();
  assert.deepEqual(store.getSettings(), { muted: false });
  assert.equal(store.getMistakeCount(), 0);
  assert.equal(storage.dump().other, 'keep');
});
