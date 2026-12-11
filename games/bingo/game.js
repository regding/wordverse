import { createGameKit } from '../../shared/gamekit.js';
import { comboMultiplier, formatScore } from '../../shared/engine.js';

const kit = createGameKit('bingo');
const $ = (id) => document.getElementById(id);

const dom = {
  intro: $('screen-intro'),
  play: $('screen-play'),
  over: $('screen-over'),
  board: $('bingo-board'),
  pauseOverlay: $('pause-overlay'),
};

const LINES = [
  [0, 1, 2, 3, 4], [5, 6, 7, 8, 9], [10, 11, 12, 13, 14], [15, 16, 17, 18, 19], [20, 21, 22, 23, 24],
  [0, 5, 10, 15, 20], [1, 6, 11, 16, 21], [2, 7, 12, 17, 22], [3, 8, 13, 18, 23], [4, 9, 14, 19, 24],
  [0, 6, 12, 18, 24], [4, 8, 12, 16, 20],
];

const state = {
  playing: false,
  paused: false,
  ending: false,
  score: 0,
  combo: 0,
  maxCombo: 0,
  correct: 0,
  wrong: 0,
  timeLeft: 90,
  bingos: 0,
  completedLines: new Set(),
  board: [],
  target: null,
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
  $('hud-bingo').textContent = `${state.bingos}/3`;
  $('hud-time').textContent = Math.max(0, state.timeLeft).toFixed(1);
  $('time-fill').style.width = `${Math.max(0, Math.min(100, (state.timeLeft / 90) * 100))}%`;
  $('time-fill').classList.toggle('low', state.timeLeft <= 15);
}

function buildBoard() {
  const words = kit.shuffle(kit.pool([1, 2]).filter((word) => word.en.length <= 9)).slice(0, 24);
  state.board = [];
  state.completedLines = new Set();
  dom.board.innerHTML = '';
  let wordIndex = 0;
  for (let i = 0; i < 25; i += 1) {
    const free = i === 12;
    const word = free ? { en: '★', zh: '免费格', tier: 0 } : words[wordIndex++];
    const cell = { word, free, marked: free, index: i };
    state.board.push(cell);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `bingo-cell${free ? ' free' : ''}${free ? ' marked' : ''}`;
    button.textContent = free ? '★' : word.en;
    button.dataset.index = String(i);
    if (free) {
      button.disabled = true;
      button.setAttribute('aria-label', '免费格');
    } else {
      button.addEventListener('click', () => chooseCell(cell, button));
    }
    dom.board.append(button);
    cell.el = button;
  }
  state.target = null;
  nextTarget();
}

function nextTarget() {
  const available = state.board.filter((cell) => !cell.free && !cell.marked);
  if (available.length === 0) {
    buildBoard();
    return;
  }
  state.target = available[Math.floor(Math.random() * available.length)].word;
  $('call-zh').textContent = state.target.zh;
  $('call-hint').textContent = `${state.target.en.length} 个字母 · 点词板上对应的英文`;
}

function chooseCell(cell, button) {
  if (!state.playing || state.paused || state.ending || cell.free || cell.marked || !state.target) return;
  kit.audio.unlock();

  if (cell.word.en === state.target.en) {
    cell.marked = true;
    button.classList.add('marked');
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    state.correct += 1;
    const points = Math.round(100 * comboMultiplier(state.combo));
    state.score += points;
    kit.mistakes.removeMistake(cell.word.en);
    kit.audio.correct(state.combo);
    checkBingo();
    updateHud();
    if (!state.ending) {
      $('call-hint').textContent = `+${points} · 继续找下一个`;
      setTimeout(() => {
        if (state.playing && !state.ending) nextTarget();
      }, 180);
    }
  } else {
    state.wrong += 1;
    state.combo = 0;
    state.timeLeft = Math.max(0, state.timeLeft - 3);
    kit.addMistake(state.target);
    kit.audio.wrong();
    button.classList.add('wrong');
    setTimeout(() => button.classList.remove('wrong'), 380);
    $('call-hint').textContent = '不是这个，-3 秒';
    updateHud();
  }
}

function checkBingo() {
  const newly = [];
  LINES.forEach((line, index) => {
    if (state.completedLines.has(index)) return;
    if (line.every((cellIndex) => state.board[cellIndex].marked)) {
      state.completedLines.add(index);
      state.bingos += 1;
      state.score += 500;
      state.timeLeft = Math.min(99, state.timeLeft + 8);
      newly.push(line);
      for (const cellIndex of line) state.board[cellIndex].el?.classList.add('bingo-line');
    }
  });
  if (newly.length > 0) {
    kit.audio.victory();
    kit.toast(`BINGO! +500 · +8 秒 · ${state.bingos}/3`);
    updateHud();
  }
  if (state.bingos >= 3 && !state.ending) {
    state.ending = true;
    kit.audio.victory();
    setTimeout(() => endGame('win'), 850);
  }
}

function startGame() {
  kit.audio.unlock();
  state.playing = true;
  state.paused = false;
  state.ending = false;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.correct = 0;
  state.wrong = 0;
  state.timeLeft = 90;
  state.bingos = 0;
  state.previousBest = kit.best();
  state.lastTs = performance.now();
  dom.pauseOverlay.hidden = true;
  showScreen('play');
  buildBoard();
  updateHud();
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
      endGame('time');
      return;
    }
  }
  state.raf = requestAnimationFrame(loop);
}

function endGame(reason) {
  if (!state.playing) return;
  state.playing = false;
  state.ending = false;
  cancelAnimationFrame(state.raf);
  const newBest = state.score > state.previousBest && state.score > 0;
  kit.record({ score: state.score, correct: state.correct, wrong: state.wrong, maxCombo: state.maxCombo, won: reason === 'win' });
  if (reason === 'win') kit.audio.victory(); else kit.audio.gameOver();
  $('over-score').textContent = formatScore(state.score);
  $('new-best').hidden = !newBest;
  $('over-bingo').textContent = String(state.bingos);
  $('over-correct').textContent = String(state.correct);
  const total = state.correct + state.wrong;
  $('over-acc').textContent = total > 0 ? `${Math.round((state.correct / total) * 100)}%` : '0%';
  $('over-combo').textContent = String(state.maxCombo);
  $('over-title').textContent = reason === 'win' ? '三条线！Bingo!' : newBest ? '新纪录' : '时间到';
  $('over-sub').textContent = reason === 'win' ? '词板被你连穿了。' : newBest ? '这次叫号很准。' : '差一点就凑齐三条线。';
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
$('btn-pause').addEventListener('click', togglePause);
$('btn-resume').addEventListener('click', togglePause);
$('btn-quit').addEventListener('click', () => {
  state.paused = false;
  dom.pauseOverlay.hidden = true;
  endGame('quit');
});
kit.mountSound($('btn-sound'));

document.addEventListener('keydown', (event) => {
  if (event.key === ' ' && state.playing) {
    event.preventDefault();
    togglePause();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.playing && !state.paused) togglePause();
});

updateIntro();
