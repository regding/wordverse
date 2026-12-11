import { createGameKit } from '../../shared/gamekit.js';
import { comboMultiplier, formatScore } from '../../shared/engine.js';

const kit = createGameKit('snake');
const $ = (id) => document.getElementById(id);
const COLS = 16;
const ROWS = 11;
const COLORS = ['#22d3ee', '#a78bfa', '#fbbf24', '#fb7185'];
const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const canvas = $('snake-canvas');
const ctx = canvas.getContext('2d');
const dom = {
  intro: $('screen-intro'),
  play: $('screen-play'),
  over: $('screen-over'),
  hearts: $('hud-hearts'),
  legend: $('legend'),
  pauseOverlay: $('pause-overlay'),
};

const state = {
  playing: false,
  paused: false,
  score: 0,
  combo: 0,
  maxCombo: 0,
  correct: 0,
  wrong: 0,
  lives: 3,
  snake: [],
  dir: DIRS.right,
  nextDir: DIRS.right,
  orbs: [],
  options: [],
  target: null,
  bag: [],
  speed: 180,
  lastStep: 0,
  freezeUntil: 0,
  lastTs: 0,
  raf: 0,
  previousBest: 0,
  cell: 30,
  offsetX: 0,
  offsetY: 0,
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

function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.max(200, rect.width);
  const height = Math.max(180, rect.height);
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  state.cell = Math.min(width / COLS, height / ROWS);
  state.offsetX = (width - state.cell * COLS) / 2;
  state.offsetY = (height - state.cell * ROWS) / 2;
  draw();
}

function draw() {
  const { cell, offsetX, offsetY } = state;
  const width = canvas.width / (Math.min(2, window.devicePixelRatio || 1));
  const height = canvas.height / (Math.min(2, window.devicePixelRatio || 1));
  ctx.clearRect(0, 0, width, height);

  ctx.save();
  ctx.translate(offsetX, offsetY);

  ctx.strokeStyle = 'rgba(170, 190, 255, .055)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x += 1) {
    ctx.beginPath();
    ctx.moveTo(x * cell, 0);
    ctx.lineTo(x * cell, ROWS * cell);
    ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y += 1) {
    ctx.beginPath();
    ctx.moveTo(0, y * cell);
    ctx.lineTo(COLS * cell, y * cell);
    ctx.stroke();
  }

  const pulse = 1 + Math.sin(performance.now() / 260) * 0.04;
  for (const orb of state.orbs) {
    const cx = (orb.x + 0.5) * cell;
    const cy = (orb.y + 0.5) * cell;
    const radius = cell * 0.38 * pulse;
    const color = COLORS[orb.n - 1];
    const gradient = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.35, 1, cx, cy, radius);
    gradient.addColorStop(0, `${color}dd`);
    gradient.addColorStop(1, `${color}44`);
    ctx.beginPath();
    ctx.fillStyle = gradient;
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `${color}aa`;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#061018';
    ctx.font = `800 ${Math.max(10, cell * 0.36)}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(orb.n), cx, cy + 1);
  }

  state.snake.forEach((segment, index) => {
    const pad = Math.max(1.4, cell * 0.08);
    const x = segment.x * cell + pad;
    const y = segment.y * cell + pad;
    const size = cell - pad * 2;
    const alpha = index === 0 ? 1 : Math.max(0.28, 0.8 - index * 0.018);
    ctx.beginPath();
    ctx.fillStyle = index === 0 ? '#7dd3fc' : `rgba(34, 211, 238, ${alpha})`;
    ctx.shadowColor = 'rgba(34, 211, 238, .45)';
    ctx.shadowBlur = index === 0 ? 14 : 5;
    const radius = Math.min(size * 0.3, 9);
    if (ctx.roundRect) {
      ctx.roundRect(x, y, size, size, radius);
    } else {
      ctx.rect(x, y, size, size);
    }
    ctx.fill();
    ctx.shadowBlur = 0;
  });

  if (state.snake.length > 0) {
    const head = state.snake[0];
    const cx = (head.x + 0.5) * cell;
    const cy = (head.y + 0.5) * cell;
    const dx = state.dir.x * cell * 0.14;
    const dy = state.dir.y * cell * 0.14;
    ctx.fillStyle = '#04121a';
    ctx.beginPath();
    ctx.arc(cx + dx - Math.abs(state.dir.y) * cell * 0.1, cy + dy - Math.abs(state.dir.x) * cell * 0.1, Math.max(1.4, cell * 0.055), 0, Math.PI * 2);
    ctx.arc(cx + dx + Math.abs(state.dir.y) * cell * 0.1, cy + dy + Math.abs(state.dir.x) * cell * 0.1, Math.max(1.4, cell * 0.055), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function refillBag() {
  state.bag = kit.shuffle(kit.pool([1, 2]).filter((word) => word.en.length <= 9));
}

function occupied() {
  return new Set([
    ...state.snake.map((segment) => `${segment.x},${segment.y}`),
    ...state.orbs.map((orb) => `${orb.x},${orb.y}`),
  ]);
}

function randomEmptyCell() {
  const used = occupied();
  for (let i = 0; i < 300; i += 1) {
    const x = Math.floor(Math.random() * COLS);
    const y = Math.floor(Math.random() * ROWS);
    if (!used.has(`${x},${y}`)) return { x, y };
  }
  return { x: 0, y: 0 };
}

function renderLegend() {
  dom.legend.innerHTML = '';
  state.options.forEach((word, index) => {
    const item = document.createElement('div');
    item.className = 'legend-item';
    item.style.setProperty('--n-color', COLORS[index]);
    const n = document.createElement('b');
    n.textContent = String(index + 1);
    const text = document.createElement('span');
    text.textContent = word.en;
    item.append(n, text);
    dom.legend.append(item);
  });
}

function spawnQuestion() {
  if (state.bag.length === 0) refillBag();
  const target = state.bag.pop();
  const distractors = kit.shuffle(kit.pool([1, 2]).filter((word) => word.en !== target.en)).slice(0, 3);
  state.target = target;
  state.options = kit.shuffle([target, ...distractors]);
  state.orbs = state.options.map((word, index) => ({
    ...randomEmptyCell(),
    word,
    n: index + 1,
  }));
  $('hud-target').textContent = target.zh;
  renderLegend();
  draw();
}

function updateHud() {
  $('hud-score').textContent = formatScore(state.score);
  $('hud-combo').textContent = state.combo > 0 ? `${state.combo} · ×${comboMultiplier(state.combo)}` : '×1';
  dom.hearts.innerHTML = '';
  for (let i = 0; i < 3; i += 1) {
    const heart = document.createElement('i');
    heart.textContent = '♥';
    if (i >= state.lives) heart.className = 'lost';
    dom.hearts.append(heart);
  }
}

function startGame() {
  kit.audio.unlock();
  state.playing = true;
  state.paused = false;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.correct = 0;
  state.wrong = 0;
  state.lives = 3;
  state.snake = [{ x: 8, y: 5 }, { x: 7, y: 5 }, { x: 6, y: 5 }];
  state.dir = DIRS.right;
  state.nextDir = DIRS.right;
  state.speed = 180;
  state.lastStep = 0;
  state.freezeUntil = 0;
  state.orbs = [];
  state.options = [];
  state.target = null;
  state.previousBest = kit.best();
  state.bag = [];
  dom.pauseOverlay.hidden = true;
  showScreen('play');
  updateHud();
  resize();
  spawnQuestion();
  cancelAnimationFrame(state.raf);
  state.raf = requestAnimationFrame(loop);
}

function handleCorrect(orb) {
  state.combo += 1;
  state.maxCombo = Math.max(state.maxCombo, state.combo);
  state.correct += 1;
  const points = Math.round((100 + state.target.en.length * 8) * comboMultiplier(state.combo));
  state.score += points;
  state.speed = Math.max(90, state.speed - 4);
  kit.mistakes.removeMistake(state.target.en);
  kit.audio.correct(state.combo);
  state.orbs = state.orbs.filter((item) => item !== orb);
  updateHud();
  spawnQuestion();
}

function handleWrong(orb) {
  state.wrong += 1;
  state.combo = 0;
  state.lives = Math.max(0, state.lives - 1);
  state.orbs = state.orbs.filter((item) => item !== orb);
  kit.addMistake(state.target);
  kit.audio.wrong();
  canvas.classList.remove('shake');
  void canvas.offsetWidth;
  canvas.classList.add('shake');
  state.freezeUntil = performance.now() + 450;
  updateHud();
  if (state.lives <= 0) {
    endGame();
  } else {
    spawnQuestion();
  }
}

function resetSnake() {
  state.snake = [{ x: 8, y: 5 }, { x: 7, y: 5 }, { x: 6, y: 5 }];
  state.dir = DIRS.right;
  state.nextDir = DIRS.right;
  state.freezeUntil = performance.now() + 650;
}

function loseLife(reason) {
  state.lives = Math.max(0, state.lives - 1);
  state.combo = 0;
  kit.audio.wrong();
  canvas.classList.remove('shake');
  void canvas.offsetWidth;
  canvas.classList.add('shake');
  updateHud();
  kit.toast(reason);
  if (state.lives <= 0) {
    endGame();
  } else {
    resetSnake();
  }
}

function step() {
  state.dir = state.nextDir;
  const head = {
    x: (state.snake[0].x + state.dir.x + COLS) % COLS,
    y: (state.snake[0].y + state.dir.y + ROWS) % ROWS,
  };
  const orb = state.orbs.find((item) => item.x === head.x && item.y === head.y);
  const willGrow = orb && orb.word.en === state.target.en;
  const body = willGrow ? state.snake : state.snake.slice(0, -1);
  if (body.some((segment) => segment.x === head.x && segment.y === head.y)) {
    loseLife('撞到自己，掉一颗心');
    return;
  }

  state.snake.unshift(head);
  if (willGrow) {
    handleCorrect(orb);
  } else {
    state.snake.pop();
    if (orb) handleWrong(orb);
  }
  draw();
}

function loop() {
  if (!state.playing) return;
  if (!state.paused && performance.now() >= state.freezeUntil) {
    if (!state.lastStep) state.lastStep = performance.now();
    if (performance.now() - state.lastStep >= state.speed) {
      state.lastStep = performance.now();
      step();
    }
  }
  draw();
  if (state.playing) state.raf = requestAnimationFrame(loop);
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
  $('over-wrong').textContent = String(state.wrong);
  $('over-combo').textContent = String(state.maxCombo);
  $('over-length').textContent = String(state.snake.length);
  $('over-title').textContent = newBest ? '新纪录' : '词蛇累倒了';
  $('over-sub').textContent = newBest ? '这条词蛇吃得又准又长。' : '再喂它几个正确的单词。';
  showScreen('over');
  updateIntro();
}

function setDirection(name) {
  const next = DIRS[name];
  if (!next) return;
  if (next.x === -state.dir.x && next.y === -state.dir.y) return;
  state.nextDir = next;
}

function togglePause() {
  if (!state.playing) return;
  state.paused = !state.paused;
  dom.pauseOverlay.hidden = !state.paused;
  if (!state.paused) state.lastStep = performance.now();
}

$('btn-start').addEventListener('click', startGame);
$('btn-again').addEventListener('click', startGame);
$('btn-pause').addEventListener('click', togglePause);
$('btn-resume').addEventListener('click', togglePause);
$('btn-quit').addEventListener('click', () => {
  state.paused = false;
  dom.pauseOverlay.hidden = true;
  endGame();
});
kit.mountSound($('btn-sound'));

for (const button of document.querySelectorAll('[data-dir]')) {
  button.addEventListener('click', () => setDirection(button.dataset.dir));
}

let pointerStart = null;
canvas.addEventListener('pointerdown', (event) => {
  pointerStart = { x: event.clientX, y: event.clientY };
});
canvas.addEventListener('pointerup', (event) => {
  if (!pointerStart) return;
  const dx = event.clientX - pointerStart.x;
  const dy = event.clientY - pointerStart.y;
  pointerStart = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
  if (Math.abs(dx) > Math.abs(dy)) setDirection(dx > 0 ? 'right' : 'left');
  else setDirection(dy > 0 ? 'down' : 'up');
});

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  const map = {
    arrowup: 'up', w: 'up',
    arrowdown: 'down', s: 'down',
    arrowleft: 'left', a: 'left',
    arrowright: 'right', d: 'right',
  };
  if (map[key] && state.playing) {
    event.preventDefault();
    setDirection(map[key]);
  }
  if (key === ' ' && state.playing) {
    event.preventDefault();
    togglePause();
  }
});

window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.playing && !state.paused) togglePause();
});

updateIntro();
