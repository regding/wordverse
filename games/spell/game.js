import { createGameKit } from '../../shared/gamekit.js';
import { comboMultiplier, formatScore } from '../../shared/engine.js';

const kit = createGameKit('spell');
const $ = (id) => document.getElementById(id);

const dom = {
  intro: $('screen-intro'),
  play: $('screen-play'),
  over: $('screen-over'),
  input: $('answer-input'),
  form: $('answer-form'),
  feedback: $('answer-feedback'),
  slots: $('slots'),
  pauseOverlay: $('pause-overlay'),
};

const state = {
  playing: false,
  paused: false,
  locked: false,
  score: 0,
  combo: 0,
  maxCombo: 0,
  correct: 0,
  wrong: 0,
  timeLeft: 60,
  elapsed: 0,
  current: null,
  bag: [],
  revealed: new Set(),
  wordStart: 0,
  lastTs: 0,
  raf: 0,
  previousBest: 0,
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
  $('hud-correct').textContent = String(state.correct);
  $('hud-time').textContent = Math.max(0, state.timeLeft).toFixed(1);
  $('time-fill').style.width = `${Math.max(0, Math.min(100, (state.timeLeft / 60) * 100))}%`;
  $('time-fill').classList.toggle('low', state.timeLeft <= 12);
}

function refillBag() {
  state.bag = kit.shuffle(kit.pool([1, 2]));
}

function renderSlots() {
  dom.slots.innerHTML = '';
  const word = state.current.en.toUpperCase();
  for (let i = 0; i < word.length; i += 1) {
    const slot = document.createElement('span');
    slot.className = 'slot';
    if (state.revealed.has(i)) {
      slot.textContent = word[i];
      slot.classList.add('revealed');
    }
    dom.slots.append(slot);
  }
  $('prompt-meta').textContent = `${word.length} 个字母 · 首字母 ${word[0]}`;
}

function nextWord() {
  if (!state.playing) return;
  if (state.bag.length === 0) refillBag();
  state.current = state.bag.pop();
  state.revealed = new Set([0]);
  state.locked = false;
  state.wordStart = performance.now();
  dom.input.value = '';
  dom.input.classList.remove('wrong', 'correct');
  dom.input.disabled = false;
  dom.feedback.textContent = '按 Enter 提交';
  dom.feedback.className = 'answer-feedback';
  $('prompt-zh').textContent = state.current.zh;
  renderSlots();
  dom.input.focus();
}

function useHint() {
  if (!state.playing || state.paused || state.locked || !state.current) return;
  const word = state.current.en.toUpperCase();
  let index = -1;
  for (let i = 0; i < word.length; i += 1) {
    if (!state.revealed.has(i)) {
      index = i;
      break;
    }
  }
  if (index < 0) {
    kit.toast('所有字母都揭示啦');
    return;
  }
  state.revealed.add(index);
  state.timeLeft = Math.max(0, state.timeLeft - 2);
  renderSlots();
  updateHud();
  kit.audio.hint();
  dom.feedback.textContent = `提示：第 ${index + 1} 个字母是 ${word[index]} · -2 秒`;
  dom.feedback.className = 'answer-feedback bad';
}

function submitAnswer(event) {
  event?.preventDefault();
  if (!state.playing || state.paused || state.locked || !state.current) return;
  const answer = dom.input.value.trim().toLowerCase();
  if (!answer) return;
  const word = state.current;
  state.locked = true;
  dom.input.disabled = true;

  if (answer === word.en.toLowerCase()) {
    const elapsed = Math.max(0.2, (performance.now() - state.wordStart) / 1000);
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    state.correct += 1;
    const speedBonus = Math.max(0, Math.round(120 - elapsed * 18));
    const points = Math.round((80 + word.en.length * 10 + speedBonus) * comboMultiplier(state.combo));
    state.score += points;
    state.timeLeft = Math.min(99, state.timeLeft + 1.5);
    kit.mistakes.removeMistake(word.en);
    kit.audio.correct(state.combo);
    dom.input.classList.add('correct');
    dom.feedback.textContent = `+${formatScore(points)} · ${elapsed.toFixed(1)} 秒 · +1.5 秒`;
    dom.feedback.className = 'answer-feedback good';
    updateHud();
    setTimeout(() => {
      if (state.playing) nextWord();
    }, 620);
  } else {
    state.wrong += 1;
    state.combo = 0;
    state.timeLeft = Math.max(0, state.timeLeft - 3);
    kit.addMistake(word);
    kit.audio.wrong();
    dom.input.classList.add('wrong');
    dom.feedback.textContent = `正确拼写：${word.en} · -3 秒`;
    dom.feedback.className = 'answer-feedback bad';
    updateHud();
    setTimeout(() => {
      if (state.playing) nextWord();
    }, 1250);
  }
}

function startGame() {
  kit.audio.unlock();
  state.playing = true;
  state.paused = false;
  state.locked = false;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.correct = 0;
  state.wrong = 0;
  state.timeLeft = 60;
  state.elapsed = 0;
  state.previousBest = kit.best();
  state.lastTs = performance.now();
  refillBag();
  dom.pauseOverlay.hidden = true;
  dom.input.disabled = false;
  showScreen('play');
  updateHud();
  nextWord();
  cancelAnimationFrame(state.raf);
  state.raf = requestAnimationFrame(loop);
}

function loop(ts) {
  const dt = state.lastTs ? Math.min(80, ts - state.lastTs) : 16;
  state.lastTs = ts;
  if (state.playing && !state.paused) {
    state.elapsed += dt / 1000;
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
  cancelAnimationFrame(state.raf);
  const newBest = state.score > state.previousBest && state.score > 0;
  kit.record({ score: state.score, correct: state.correct, wrong: state.wrong, maxCombo: state.maxCombo });
  kit.audio.gameOver();
  $('over-score').textContent = formatScore(state.score);
  $('new-best').hidden = !newBest;
  $('over-correct').textContent = String(state.correct);
  const total = state.correct + state.wrong;
  $('over-acc').textContent = total > 0 ? `${Math.round((state.correct / total) * 100)}%` : '0%';
  $('over-combo').textContent = String(state.maxCombo);
  $('over-speed').textContent = String(Math.round(state.correct / Math.max(0.5, state.elapsed / 60)));
  $('over-title').textContent = newBest ? '新纪录' : '时间到';
  $('over-sub').textContent = newBest ? '手速与词汇量都在线。' : '风暴停了，单词留下了。';
  showScreen('over');
  updateIntro();
}

function togglePause() {
  if (!state.playing) return;
  state.paused = !state.paused;
  dom.pauseOverlay.hidden = !state.paused;
  dom.input.disabled = state.paused || state.locked;
  if (!state.paused) {
    state.lastTs = performance.now();
    dom.input.focus();
  }
}

$('btn-start').addEventListener('click', startGame);
$('btn-again').addEventListener('click', startGame);
$('btn-hint').addEventListener('click', useHint);
$('btn-pause').addEventListener('click', togglePause);
$('btn-resume').addEventListener('click', togglePause);
$('btn-quit').addEventListener('click', () => {
  state.paused = false;
  dom.pauseOverlay.hidden = true;
  endGame();
});
dom.form.addEventListener('submit', submitAnswer);
kit.mountSound($('btn-sound'));

document.addEventListener('keydown', (event) => {
  if (event.key === 'h' || event.key === 'H') {
    event.preventDefault();
    useHint();
  }
  if (event.key === ' ' && state.playing && document.activeElement !== dom.input) {
    event.preventDefault();
    togglePause();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.playing && !state.paused) togglePause();
});

updateIntro();
