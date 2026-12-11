import test from 'node:test';
import assert from 'node:assert/strict';

import { WORDS, WORDS_BY_TIER, WORD_COUNT } from '../shared/words.js';
import {
  buildQuestion,
  buildWordQuestion,
  bossHp,
  comboMultiplier,
  createDeck,
  isBossWave,
  mulberry32,
  questionDuration,
  scrambleWord,
  scoreAnswer,
  shuffle,
  tierChoicesForWave,
  accuracy,
} from '../shared/engine.js';

test('词库至少 180 个，英文与中文释义都唯一，三档难度齐全', () => {
  assert.ok(WORD_COUNT >= 180, `expected >= 180 words, got ${WORD_COUNT}`);
  assert.equal(new Set(WORDS.map((word) => word.en)).size, WORD_COUNT);
  assert.equal(new Set(WORDS.map((word) => word.zh)).size, WORD_COUNT);
  for (const word of WORDS) {
    assert.ok([1, 2, 3].includes(word.tier), `${word.en} has invalid tier`);
    assert.ok(word.en.length > 0 && word.zh.length > 0);
  }
  for (const tier of [1, 2, 3]) {
    assert.ok(WORDS_BY_TIER[tier].length >= 40, `tier ${tier} too small`);
  }
});

test('mulberry32 与 shuffle 可复现，且不丢元素', () => {
  const a = shuffle([1, 2, 3, 4, 5, 6, 7, 8], mulberry32(42));
  const b = shuffle([1, 2, 3, 4, 5, 6, 7, 8], mulberry32(42));
  assert.deepEqual(a, b);
  assert.deepEqual([...a].sort((x, y) => x - y), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.notDeepEqual(a, [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('createDeck 返回打乱副本而不修改原数组', () => {
  const source = [1, 2, 3, 4, 5];
  const deck = createDeck(source, mulberry32(7));
  assert.notEqual(deck, source);
  assert.deepEqual([...deck].sort(), [1, 2, 3, 4, 5]);
  assert.deepEqual(source, [1, 2, 3, 4, 5]);
});

test('buildQuestion 生成 4 个唯一选项，且答案索引正确', () => {
  const rng = mulberry32(2026);
  for (const word of WORDS.slice(0, 120)) {
    const q = buildQuestion(word, WORDS, rng);
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    assert.equal(q.options[q.answerIndex], word.zh);
    assert.ok(q.options.includes(word.zh));
    assert.ok(!q.options.includes(word.en));
  }
});

test('buildQuestion 同种子可复现，且不会重复正确释义', () => {
  const word = WORDS[0];
  const q1 = buildQuestion(word, WORDS, mulberry32(9));
  const q2 = buildQuestion(word, WORDS, mulberry32(9));
  assert.deepEqual(q1.options, q2.options);
  assert.equal(new Set(q1.options).size, 4);
});

test('comboMultiplier 每 5 连击 +0.5，最高 4 倍', () => {
  assert.equal(comboMultiplier(0), 1);
  assert.equal(comboMultiplier(4), 1);
  assert.equal(comboMultiplier(5), 1.5);
  assert.equal(comboMultiplier(9), 1.5);
  assert.equal(comboMultiplier(10), 2);
  assert.equal(comboMultiplier(30), 4);
  assert.equal(comboMultiplier(999), 4);
});

test('scoreAnswer 计入时间奖励、连击倍率与金色翻倍', () => {
  assert.deepEqual(scoreAnswer({ remaining: 10, duration: 10, combo: 0, golden: false }), {
    points: 200,
    multiplier: 1,
    timeBonus: 100,
  });
  assert.deepEqual(scoreAnswer({ remaining: 10, duration: 10, combo: 5, golden: false }), {
    points: 300,
    multiplier: 1.5,
    timeBonus: 100,
  });
  assert.deepEqual(scoreAnswer({ remaining: 10, duration: 10, combo: 5, golden: true }), {
    points: 600,
    multiplier: 1.5,
    timeBonus: 100,
  });
  assert.equal(scoreAnswer({ remaining: 0, duration: 10, combo: 0 }).points, 100);
  assert.equal(scoreAnswer({ remaining: -5, duration: 10, combo: 0 }).points, 100);
  assert.equal(scoreAnswer({ remaining: 99, duration: 10, combo: 0 }).timeBonus, 100);
});

test('波次、时长与 Boss 规则正确', () => {
  assert.equal(isBossWave(1), false);
  assert.equal(isBossWave(5), true);
  assert.equal(isBossWave(10), true);
  assert.equal(bossHp(5), 7);
  assert.equal(bossHp(10), 9);

  assert.equal(questionDuration(1, 'campaign'), 14);
  assert.ok(Math.abs(questionDuration(2, 'campaign') - 13.4) < 1e-9);
  assert.equal(questionDuration(99, 'campaign'), 7.5);
  assert.equal(questionDuration(5, 'campaign'), 11);
  assert.equal(questionDuration(1, 'sprint'), 9);
  assert.equal(questionDuration(1, 'review'), 18);

  assert.deepEqual(tierChoicesForWave(1), [1]);
  assert.deepEqual(tierChoicesForWave(5), [1, 2]);
  assert.deepEqual(tierChoicesForWave(8), [2]);
  assert.deepEqual(tierChoicesForWave(12), [2, 3]);
});

test('accuracy 处理零题与四舍五入', () => {
  assert.equal(accuracy(0, 0), 0);
  assert.equal(accuracy(8, 2), 80);
  assert.equal(accuracy(2, 1), 67);
});

test('buildWordQuestion 生成 4 个唯一英文选项且包含答案', () => {
  const rng = mulberry32(88);
  for (const word of WORDS.slice(0, 80)) {
    const q = buildWordQuestion(word, WORDS, rng);
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    assert.equal(q.options[q.answerIndex], word.en);
    assert.ok(q.options.includes(word.en));
  }
});

test('scrambleWord 保留全部字母并打乱顺序', () => {
  for (const word of WORDS.slice(0, 40)) {
    const scrambled = scrambleWord(word.en, mulberry32(3));
    assert.equal([...scrambled].sort().join(''), [...word.en.toUpperCase()].sort().join(''));
    assert.equal(scrambled.length, word.en.length);
  }
  assert.notDeepEqual(scrambleWord('planet', mulberry32(4)), [...'PLANET']);
});

