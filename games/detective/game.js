import { createGameKit } from '../../shared/gamekit.js';
import { buildWordQuestion, comboMultiplier, formatScore } from '../../shared/engine.js';

const kit = createGameKit('detective');
const $ = (id) => document.getElementById(id);

const dom = {
  intro: $('screen-intro'),
  play: $('screen-play'),
  over: $('screen-over'),
  clues: $('clue-list'),
  suspects: $('suspects'),
  hearts: $('hud-hearts'),
  pauseOverlay: $('pause-overlay'),
};

const state = {
  playing: false,
  paused: false,
  caseActive: false,
  score: 0,
  combo: 0,
  maxCombo: 0,
  correct: 0,
  wrong: 0,
  lives: 3,
  casesSolved: 0,
  caseNumber: 0,
  timeLeft: 30,
  question: null,
  cluesUsed: 0,
  clues: [],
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
  $('hud-case').textContent = `#${state.caseNumber}`;
  dom.hearts.innerHTML = '';
  for (let i = 0; i < 3; i += 1) {
    const heart = document.createElement('i');
    heart.textContent = '♥';
    if (i >= state.lives) heart.className = 'lost';
    dom.hearts.append(heart);
  }
  $('case-timer').textContent = `${Math.max(0, state.timeLeft).toFixed(1)}s`;
  $('case-fill').style.width = `${Math.max(0, Math.min(100, (state.timeLeft / 30) * 100))}%`;
}

function nextCase() {
  if (!state.playing) return;
  state.caseNumber += 1;
  state.caseActive = true;
  state.timeLeft = 30;
  state.cluesUsed = 1;
  const tier = state.casesSolved < 2 ? 1 : state.casesSolved < 5 ? 2 : 3;
  const word = kit.pick([tier]);
  const pool = kit.pool([tier]);
  state.question = buildWordQuestion(word, pool);
  state.clues = [
    `释义：${word.zh}`,
    `首字母：${word.en[0].toUpperCase()}`,
    `长度：${word.en.length} 个字母`,
    `尾字母：${word.en[word.en.length - 1].toUpperCase()}`,
  ];
  $('suspect-hint').textContent = '点击一个单词指认';
  renderClues();
  renderSuspects();
  updateHud();
}

function renderClues() {
  dom.clues.innerHTML = '';
  for (let i = 0; i < 4; i += 1) {
    const item = document.createElement('div');
    item.className = `clue-item${i >= state.cluesUsed ? ' locked' : ''}`;
    item.textContent = i < state.cluesUsed ? state.clues[i] : `线索 ${i + 1}：未调查`;
    dom.clues.append(item);
  }
  $('clue-count').textContent = String(4 - state.cluesUsed);
  $('btn-clue').disabled = !state.caseActive || state.cluesUsed >= 4;
}

function renderSuspects() {
  dom.suspects.innerHTML = '';
  state.question.options.forEach((option, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'suspect';
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = `SUSPECT ${index + 1}`;
    const word = document.createElement('b');
    word.textContent = option;
    const meta = document.createElement('small');
    meta.textContent = `${option.length} 个字母`;
    button.append(num, word, meta);
    button.addEventListener('click', () => accuse(index));
    dom.suspects.append(button);
  });
}

function revealClue() {
  if (!state.playing || state.paused || !state.caseActive || state.cluesUsed >= 4) return;
  state.cluesUsed += 1;
  kit.audio.hint();
  renderClues();
  updateHud();
}

function accuse(index) {
  if (!state.playing || state.paused || !state.caseActive || !state.question) return;
  state.caseActive = false;
  const buttons = [...dom.suspects.children];
  const isCorrect = index === state.question.answerIndex;
  buttons.forEach((button) => { button.disabled = true; });
  $('btn-clue').disabled = true;

  if (isCorrect) {
    buttons[index]?.classList.add('correct');
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    state.correct += 1;
    state.casesSolved += 1;
    const cluePenalty = (state.cluesUsed - 1) * 70;
    const timeBonus = Math.round(state.timeLeft * 6);
    const points = Math.max(80, Math.round((420 - cluePenalty + timeBonus) * comboMultiplier(state.combo)));
    state.score += points;
    kit.mistakes.removeMistake(state.question.word.en);
    kit.audio.correct(state.combo);
    $('suspect-hint').textContent = `破案！+${formatScore(points)} 分`;
    updateHud();
    if (state.casesSolved % 3 === 0 && state.lives < 3) {
      state.lives += 1;
      kit.toast('连续破案 · 恢复 1 颗心');
      updateHud();
    }
    setTimeout(() => {
      if (state.playing) nextCase();
    }, 1050);
  } else {
    buttons[index]?.classList.add('wrong');
    buttons[state.question.answerIndex]?.classList.add('correct');
    state.wrong += 1;
    state.combo = 0;
    state.lives = Math.max(0, state.lives - 1);
    kit.addMistake(state.question.word);
    kit.audio.wrong();
    $('suspect-hint').textContent = `指认错误，真凶是 ${state.question.word.en}`;
    updateHud();
    setTimeout(() => {
      if (!state.playing) return;
      if (state.lives <= 0) endGame();
      else nextCase();
    }, 1250);
  }
}

function startGame() {
  kit.audio.unlock();
  state.playing = true;
  state.paused = false;
  state.caseActive = false;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.correct = 0;
  state.wrong = 0;
  state.lives = 3;
  state.casesSolved = 0;
  state.caseNumber = 0;
  state.timeLeft = 30;
  state.previousBest = kit.best();
  state.lastTs = performance.now();
  dom.pauseOverlay.hidden = true;
  showScreen('play');
  nextCase();
  cancelAnimationFrame(state.raf);
  state.raf = requestAnimationFrame(loop);
}

function loop(ts) {
  if (!state.playing) return;
  const dt = state.lastTs ? Math.min(80, ts - state.lastTs) : 16;
  state.lastTs = ts;
  if (!state.paused && state.caseActive) {
    state.timeLeft = Math.max(0, state.timeLeft - dt / 1000);
    updateHud();
    if (state.timeLeft <= 0) {
      state.caseActive = false;
      state.wrong += 1;
      state.combo = 0;
      state.lives = Math.max(0, state.lives - 1);
      kit.addMistake(state.question.word);
      kit.audio.wrong();
      $('suspect-hint').textContent = `超时，真凶是 ${state.question.word.en}`;
      [...dom.suspects.children].forEach((button, index) => {
        button.disabled = true;
        if (index === state.question.answerIndex) button.classList.add('correct');
      });
      updateHud();
      setTimeout(() => {
        if (!state.playing) return;
        if (state.lives <= 0) endGame();
        else nextCase();
      }, 1250);
    }
  }
  state.raf = requestAnimationFrame(loop);
}

function endGame() {
  if (!state.playing) return;
  state.playing = false;
  state.caseActive = false;
  cancelAnimationFrame(state.raf);
  const newBest = state.score > state.previousBest && state.score > 0;
  kit.record({ score: state.score, correct: state.correct, wrong: state.wrong, maxCombo: state.maxCombo });
  kit.audio.gameOver();
  $('over-score').textContent = formatScore(state.score);
  $('new-best').hidden = !newBest;
  $('over-cases').textContent = String(state.casesSolved);
  $('over-correct').textContent = String(state.correct);
  const total = state.correct + state.wrong;
  $('over-acc').textContent = total > 0 ? `${Math.round((state.correct / total) * 100)}%` : '0%';
  $('over-combo').textContent = String(state.maxCombo);
  $('over-title').textContent = newBest ? '名侦探' : '侦探下班';
  $('over-sub').textContent = newBest ? '线索越少，赏金越高，你做到了。' : '线索还在，案件未破。';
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
$('btn-clue').addEventListener('click', revealClue);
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
  const key = event.key.toLowerCase();
  if (key >= '1' && key <= '4') {
    event.preventDefault();
    accuse(Number(key) - 1);
  } else if (key === 'c') {
    revealClue();
  } else if (key === ' ') {
    event.preventDefault();
    togglePause();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.playing && !state.paused) togglePause();
});

updateIntro();
