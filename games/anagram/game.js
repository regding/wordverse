import { createGameKit } from '../../shared/gamekit.js';
import { comboMultiplier, formatScore, scrambleWord } from '../../shared/engine.js';

const kit = createGameKit('anagram');
const $ = (id) => document.getElementById(id);

const dom = {
  intro: $('screen-intro'),
  play: $('screen-play'),
  over: $('screen-over'),
  slots: $('answer-slots'),
  bank: $('letter-bank'),
  tip: $('forge-tip'),
  pauseOverlay: $('pause-overlay'),
};

const state = {
  playing: false,
  paused: false,
  checking: false,
  score: 0,
  combo: 0,
  maxCombo: 0,
  correct: 0,
  wrong: 0,
  timeLeft: 90,
  current: null,
  slots: [],
  bank: [],
  revealed: new Set(),
  bag: [],
  wordStart: 0,
  totalSolveTime: 0,
  lastTs: 0,
  raf: 0,
  previousBest: 0,
  tileId: 0,
};

function showScreen(name) {
  for (const [key, el] of [['intro', dom.intro], ['play', dom.play], ['over', dom.over]]) {
    el.classList.toggle('active', key === name);
  }
}

function updateIntro() {
  $('best-score').textContent = formatScore(kit.best());
  $('plays').textContent = String(kit.plays());
}

function updateHud() {
  $('hud-score').textContent = formatScore(state.score);
  $('hud-combo').textContent = state.combo > 0 ? `${state.combo} · ×${comboMultiplier(state.combo)}` : '×1';
  $('hud-forged').textContent = String(state.correct);
  $('hud-time').textContent = Math.max(0, state.timeLeft).toFixed(1);
  $('time-fill').style.width = `${Math.max(0, Math.min(100, (state.timeLeft / 90) * 100))}%`;
  $('time-fill').classList.toggle('low', state.timeLeft <= 15);
}

function refillBag() {
  state.bag = kit.shuffle(kit.pool([1, 2]).filter((word) => word.en.length >= 4 && word.en.length <= 11));
}

function renderSlots() {
  dom.slots.innerHTML = '';
  const word = state.current.en.toUpperCase();
  for (let i = 0; i < word.length; i += 1) {
    const tile = state.slots[i];
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'answer-slot';
    if (tile) {
      slot.textContent = tile.char;
      slot.classList.add('filled');
      slot.addEventListener('click', () => removeFromSlot(i));
    } else if (state.revealed.has(i)) {
      slot.textContent = word[i];
      slot.classList.add('hint');
      slot.title = '提示字母';
    }
    dom.slots.append(slot);
  }
}

function renderBank() {
  dom.bank.innerHTML = '';
  for (const tile of state.bank) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `letter-tile${tile.used ? ' used' : ''}`;
    button.textContent = tile.char;
    button.disabled = tile.used;
    button.addEventListener('click', () => placeTile(tile));
    dom.bank.append(button);
  }
}

function render() {
  renderSlots();
  renderBank();
  updateHud();
}

function newWord() {
  if (state.bag.length === 0) refillBag();
  state.current = state.bag.pop();
  state.slots = new Array(state.current.en.length).fill(null);
  state.revealed = new Set();
  state.checking = false;
  state.wordStart = performance.now();
  state.bank = scrambleWord(state.current.en).map((char) => ({ id: state.tileId++, char, used: false }));
  $('forge-zh').textContent = state.current.zh;
  $('forge-meta').textContent = `${state.current.en.length} 个字母 · 点击或键盘输入`;
  dom.tip.textContent = '点击字母开始拼写';
  render();
}

function placeTile(tile) {
  if (!state.playing || state.paused || state.checking || tile.used) return;
  const index = state.slots.findIndex((slot) => slot === null);
  if (index < 0) return;
  state.slots[index] = tile;
  tile.used = true;
  kit.audio.unlock();
  kit.audio.click();
  state.revealed.delete(index);
  render();
  if (state.slots.every(Boolean)) {
    state.checking = true;
    setTimeout(checkAnswer, 140);
  } else {
    dom.tip.textContent = '继续拼，拼满会自动检验';
  }
}

function removeFromSlot(index) {
  if (!state.playing || state.paused || state.checking) return;
  const tile = state.slots[index];
  if (!tile) return;
  tile.used = false;
  state.slots[index] = null;
  kit.audio.click();
  render();
}

function clearSlots() {
  if (!state.playing || state.paused || state.checking) return;
  for (const tile of state.slots) if (tile) tile.used = false;
  state.slots = state.slots.map(() => null);
  render();
  dom.tip.textContent = '已清空，重新拼';
}

function checkAnswer() {
  if (!state.playing || !state.current) return;
  const attempt = state.slots.map((tile) => tile?.char || '').join('');
  const answer = state.current.en.toUpperCase();
  const slots = [...dom.slots.children];

  if (attempt === answer) {
    const elapsed = Math.max(0.3, (performance.now() - state.wordStart) / 1000);
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    state.correct += 1;
    state.totalSolveTime += elapsed;
    const speedBonus = Math.max(0, Math.round(120 - elapsed * 16));
    const points = Math.round((100 + answer.length * 12 + speedBonus) * comboMultiplier(state.combo));
    state.score += points;
    state.timeLeft = Math.min(99, state.timeLeft + 1.5);
    slots.forEach((slot) => slot.classList.add('correct'));
    kit.mistakes.removeMistake(state.current.en);
    kit.audio.correct(state.combo);
    dom.tip.textContent = `词晶锻成 +${formatScore(points)} · ${elapsed.toFixed(1)} 秒`;
    updateHud();
    setTimeout(() => {
      if (state.playing) newWord();
    }, 620);
  } else {
    state.wrong += 1;
    state.combo = 0;
    state.timeLeft = Math.max(0, state.timeLeft - 2);
    kit.addMistake(state.current);
    slots.forEach((slot) => slot.classList.add('wrong'));
    kit.audio.wrong();
    dom.tip.textContent = `拼错了，正确拼写会在下一题揭晓 · -2 秒`;
    updateHud();
    setTimeout(() => {
      if (!state.playing) return;
      for (const tile of state.slots) if (tile) tile.used = false;
      state.slots = state.slots.map(() => null);
      state.checking = false;
      state.wordStart = performance.now();
      render();
      dom.tip.textContent = '再来一次，字母都在';
    }, 700);
  }
}

function useHint() {
  if (!state.playing || state.paused || state.checking) return;
  const index = state.slots.findIndex((slot) => slot === null);
  if (index < 0) {
    kit.toast('已经拼满了，直接检验吧');
    return;
  }
  state.revealed.add(index);
  state.timeLeft = Math.max(0, state.timeLeft - 2);
  kit.audio.hint();
  dom.tip.textContent = `提示：第 ${index + 1} 个字母是 ${state.current.en[index].toUpperCase()} · -2 秒`;
  render();
}

function shuffleBank() {
  if (!state.playing || state.paused || state.checking) return;
  state.bank = kit.shuffle(state.bank);
  kit.audio.click();
  render();
  dom.tip.textContent = '字母已重新排列';
}

function startGame() {
  kit.audio.unlock();
  state.playing = true;
  state.paused = false;
  state.checking = false;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.correct = 0;
  state.wrong = 0;
  state.timeLeft = 90;
  state.totalSolveTime = 0;
  state.previousBest = kit.best();
  state.lastTs = performance.now();
  state.bag = [];
  dom.pauseOverlay.hidden = true;
  showScreen('play');
  newWord();
  cancelAnimationFrame(state.raf);
  state.raf = requestAnimationFrame(loop);
}

function loop(ts) {
  if (!state.playing) return;
  const dt = state.lastTs ? Math.min(80, ts - state.lastTs) : 16;
  state.lastTs = ts;
  if (!state.paused) {
    state.timeLeft = Math.max(0, state.timeLeft - dt / 1000);
    updateHud();
    if (state.timeLeft <= 0) {
      endGame();
      return;
    }
  }
  state.raf = requestAnimationFrame(loop);
}

function endGame() {
  if (!state.playing) return;
  state.playing = false;
  state.checking = false;
  cancelAnimationFrame(state.raf);
  const newBest = state.score > state.previousBest && state.score > 0;
  kit.record({ score: state.score, correct: state.correct, wrong: state.wrong, maxCombo: state.maxCombo });
  kit.audio.gameOver();
  $('over-score').textContent = formatScore(state.score);
  $('new-best').hidden = !newBest;
  $('over-forged').textContent = String(state.correct);
  const total = state.correct + state.wrong;
  $('over-acc').textContent = total > 0 ? `${Math.round((state.correct / total) * 100)}%` : '0%';
  $('over-combo').textContent = String(state.maxCombo);
  $('over-time').textContent = state.correct > 0 ? `${(state.totalSolveTime / state.correct).toFixed(1)}s` : '0s';
  $('over-title').textContent = newBest ? '新纪录' : '时间到';
  $('over-sub').textContent = newBest ? '这炉词晶成色极好。' : '炉火熄了，字母还在。';
  showScreen('over');
  updateIntro();
}

function togglePause() {
  if (!state.playing) return;
  state.paused = !state.paused;
  dom.pauseOverlay.hidden = !state.paused;
  if (!state.paused) state.lastTs = performance.now();
}

$('btn-start').addEventListener('click', startGame);
$('btn-again').addEventListener('click', startGame);
$('btn-hint').addEventListener('click', useHint);
$('btn-shuffle').addEventListener('click', shuffleBank);
$('btn-clear').addEventListener('click', clearSlots);
$('btn-pause').addEventListener('click', togglePause);
$('btn-resume').addEventListener('click', togglePause);
$('btn-quit').addEventListener('click', () => {
  state.paused = false;
  dom.pauseOverlay.hidden = true;
  endGame();
});
kit.mountSound($('btn-sound'));

document.addEventListener('keydown', (event) => {
  if (!state.playing) return;
  const key = event.key;
  if (key === ' ') {
    event.preventDefault();
    togglePause();
    return;
  }
  if (key === 'h' || key === 'H') {
    event.preventDefault();
    useHint();
    return;
  }
  if (key === 'r' || key === 'R') {
    event.preventDefault();
    shuffleBank();
    return;
  }
  if (key === 'Backspace') {
    event.preventDefault();
    const index = state.slots.reduce((last, slot, i) => (slot ? i : last), -1);
    if (index >= 0) removeFromSlot(index);
    return;
  }
  if (/^[a-zA-Z]$/.test(key)) {
    event.preventDefault();
    const tile = state.bank.find((item) => !item.used && item.char === key.toUpperCase());
    if (tile) placeTile(tile);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.playing && !state.paused) togglePause();
});

updateIntro();
