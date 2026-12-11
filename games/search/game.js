import { createGameKit } from '../../shared/gamekit.js';
import { comboMultiplier, formatScore } from '../../shared/engine.js';

const kit = createGameKit('search');
const $ = (id) => document.getElementById(id);
const SIZE = 10;
const DIRECTIONS = [
  [1, 0], [0, 1], [1, 1], [1, -1],
  [-1, 0], [0, -1], [-1, -1], [-1, 1],
];
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const dom = {
  intro: $('screen-intro'),
  play: $('screen-play'),
  over: $('screen-over'),
  grid: $('letter-grid'),
  wordList: $('word-list'),
  pauseOverlay: $('pause-overlay'),
};

const state = {
  playing: false,
  paused: false,
  ending: false,
  score: 0,
  combo: 0,
  maxCombo: 0,
  correct: 0,
  wrong: 0,
  timeLeft: 120,
  words: [],
  remaining: [],
  foundWords: new Set(),
  target: null,
  grid: [],
  placements: {},
  cellEls: [],
  drag: null,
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
  $('hud-found').textContent = `${state.foundWords.size}/6`;
  $('hud-time').textContent = Math.max(0, state.timeLeft).toFixed(1);
  $('time-fill').style.width = `${Math.max(0, Math.min(100, (state.timeLeft / 120) * 100))}%`;
  $('time-fill').classList.toggle('low', state.timeLeft <= 20);
}

function tryBuild(words) {
  const grid = new Array(SIZE * SIZE).fill('');
  const placements = {};
  for (const word of words) {
    const letters = [...word.en.toUpperCase()];
    let placed = false;
    for (let attempt = 0; attempt < 400; attempt += 1) {
      const [dx, dy] = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
      const sx = Math.floor(Math.random() * SIZE);
      const sy = Math.floor(Math.random() * SIZE);
      const ex = sx + dx * (letters.length - 1);
      const ey = sy + dy * (letters.length - 1);
      if (ex < 0 || ex >= SIZE || ey < 0 || ey >= SIZE) continue;
      const cells = [];
      let ok = true;
      for (let i = 0; i < letters.length; i += 1) {
        const x = sx + dx * i;
        const y = sy + dy * i;
        const index = y * SIZE + x;
        if (grid[index] && grid[index] !== letters[i]) {
          ok = false;
          break;
        }
        cells.push({ x, y, index });
      }
      if (!ok) continue;
      cells.forEach((cell, i) => { grid[cell.index] = letters[i]; });
      placements[word.en] = cells;
      placed = true;
      break;
    }
    if (!placed) return null;
  }
  for (let i = 0; i < grid.length; i += 1) {
    if (!grid[i]) grid[i] = ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return { grid, placements };
}

function buildPuzzle() {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const words = kit.shuffle(kit.pool([1, 2]).filter((word) => word.en.length >= 4 && word.en.length <= 9)).slice(0, 6);
    const built = tryBuild(words);
    if (!built) continue;
    state.words = words;
    state.remaining = [...words];
    state.foundWords = new Set();
    state.grid = built.grid;
    state.placements = built.placements;
    state.cellEls = [];
    dom.grid.innerHTML = '';
    for (let i = 0; i < state.grid.length; i += 1) {
      const x = i % SIZE;
      const y = Math.floor(i / SIZE);
      const cell = document.createElement('div');
      cell.className = 'grid-cell';
      cell.dataset.x = String(x);
      cell.dataset.y = String(y);
      cell.textContent = state.grid[i];
      cell.setAttribute('role', 'gridcell');
      dom.grid.append(cell);
      state.cellEls.push(cell);
    }
    state.target = null;
    nextTarget();
    return;
  }
  kit.toast('词阵生成失败，请再试一次');
}

function renderWordList() {
  dom.wordList.innerHTML = '';
  for (const word of state.words) {
    const item = document.createElement('li');
    const en = document.createElement('b');
    en.textContent = word.en;
    const zh = document.createElement('span');
    const found = state.foundWords.has(word.en);
    zh.textContent = found ? word.zh : '';
    item.className = found ? 'found' : '';
    item.append(en, zh);
    dom.wordList.append(item);
  }
}

function nextTarget() {
  if (state.remaining.length === 0) {
    state.ending = true;
    setTimeout(() => endGame(true), 650);
    return;
  }
  state.target = state.remaining[Math.floor(Math.random() * state.remaining.length)];
  $('target-zh').textContent = state.target.zh;
  $('target-hint').textContent = `${state.target.en.length} 个字母 · 拖动选择`;
  $('search-tip').textContent = '按住起点字母，拖到终点后松开';
  renderWordList();
  updateHud();
}

function clearSelection() {
  for (const cell of state.cellEls) cell.classList.remove('selecting');
}

function cellFromPoint(clientX, clientY) {
  const el = document.elementFromPoint(clientX, clientY);
  return el?.closest?.('.grid-cell') || null;
}

function pathBetween(start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (dx === 0 && dy === 0) return [start];
  if (dx !== 0 && dy !== 0 && Math.abs(dx) !== Math.abs(dy)) return null;
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  const path = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = start.x + stepX * i;
    const y = start.y + stepY * i;
    if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return null;
    path.push({ x, y, index: y * SIZE + x });
  }
  return path;
}

function highlightPath(path) {
  clearSelection();
  for (const point of path) state.cellEls[point.index]?.classList.add('selecting');
}

function selectWord(path) {
  const selected = path.map((point) => state.grid[point.index]).join('');
  const target = state.target.en.toUpperCase();
  const reversed = [...target].reverse().join('');
  return selected === target || selected === reversed;
}

function handleFound(path) {
  const word = state.target;
  state.target = null;
  state.foundWords.add(word.en);
  state.remaining = state.remaining.filter((item) => item.en !== word.en);
  state.combo += 1;
  state.maxCombo = Math.max(state.maxCombo, state.combo);
  state.correct += 1;
  const points = Math.round((100 + word.en.length * 10) * comboMultiplier(state.combo));
  state.score += points;
  state.timeLeft = Math.min(150, state.timeLeft + 4);
  for (const cell of state.placements[word.en] || []) {
    state.cellEls[cell.index]?.classList.add('found');
  }
  for (const cell of path || []) {
    state.cellEls[cell.index]?.classList.add('found');
  }
  kit.mistakes.removeMistake(word.en);
  kit.audio.correct(state.combo);
  $('search-tip').textContent = `找到 ${word.en} · ${word.zh} · +${points} 分 · +4 秒`;
  renderWordList();
  updateHud();
  if (state.remaining.length === 0) {
    state.ending = true;
    setTimeout(() => endGame(true), 700);
  } else {
    setTimeout(() => {
      if (state.playing && !state.ending) nextTarget();
    }, 500);
  }
}

function handleWrong() {
  state.wrong += 1;
  state.combo = 0;
  state.timeLeft = Math.max(0, state.timeLeft - 2);
  kit.addMistake(state.target);
  kit.audio.wrong();
  dom.grid.classList.remove('shake');
  void dom.grid.offsetWidth;
  dom.grid.classList.add('shake');
  $('search-tip').textContent = '不是这个单词，-2 秒，再找找';
  updateHud();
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
  state.timeLeft = 120;
  state.previousBest = kit.best();
  state.lastTs = performance.now();
  state.drag = null;
  dom.pauseOverlay.hidden = true;
  showScreen('play');
  buildPuzzle();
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
      endGame(false);
      return;
    }
  }
  state.raf = requestAnimationFrame(loop);
}

function endGame(win) {
  if (!state.playing) return;
  state.playing = false;
  state.ending = false;
  cancelAnimationFrame(state.raf);
  if (win) state.score += 1000 + Math.round(state.timeLeft) * 10;
  const newBest = state.score > state.previousBest && state.score > 0;
  kit.record({ score: state.score, correct: state.correct, wrong: state.wrong, maxCombo: state.maxCombo, won: win });
  if (win) kit.audio.victory(); else kit.audio.gameOver();
  $('over-score').textContent = formatScore(state.score);
  $('new-best').hidden = !newBest;
  $('over-found').textContent = String(state.foundWords.size);
  const total = state.correct + state.wrong;
  $('over-acc').textContent = total > 0 ? `${Math.round((state.correct / total) * 100)}%` : '0%';
  $('over-combo').textContent = String(state.maxCombo);
  $('over-time').textContent = `${Math.max(0, state.timeLeft).toFixed(0)}s`;
  $('over-title').textContent = win ? '全部找到！' : newBest ? '新纪录' : '时间到';
  $('over-sub').textContent = win ? '六个单词都被你从字母里揪出来了。' : '还有单词藏在字母里。';
  showScreen('over');
  updateIntro();
}

function togglePause() {
  if (!state.playing) return;
  state.paused = !state.paused;
  dom.pauseOverlay.hidden = !state.paused;
  if (!state.paused) state.lastTs = performance.now();
}

dom.grid.addEventListener('pointerdown', (event) => {
  if (!state.playing || state.paused || state.ending) return;
  const cell = event.target.closest('.grid-cell');
  if (!cell) return;
  const start = { x: Number(cell.dataset.x), y: Number(cell.dataset.y) };
  state.drag = { start, path: [start] };
  highlightPath(state.drag.path);
  try {
    dom.grid.setPointerCapture?.(event.pointerId);
  } catch {
    // synthetic pointer events in smoke tests have no active pointer
  }
  event.preventDefault();
});

dom.grid.addEventListener('pointermove', (event) => {
  if (!state.drag) return;
  const cell = cellFromPoint(event.clientX, event.clientY);
  if (!cell) return;
  const end = { x: Number(cell.dataset.x), y: Number(cell.dataset.y) };
  const path = pathBetween(state.drag.start, end);
  if (path) {
    state.drag.path = path;
    highlightPath(path);
  }
});

window.addEventListener('pointerup', () => {
  if (!state.drag) return;
  const path = state.drag.path;
  state.drag = null;
  clearSelection();
  if (!state.playing || state.paused || state.ending || !state.target) return;
  if (!path || path.length < 2) return;
  if (selectWord(path)) handleFound(path);
  else handleWrong();
});

$('btn-start').addEventListener('click', startGame);
$('btn-again').addEventListener('click', startGame);
$('btn-pause').addEventListener('click', togglePause);
$('btn-resume').addEventListener('click', togglePause);
$('btn-quit').addEventListener('click', () => {
  state.paused = false;
  dom.pauseOverlay.hidden = true;
  endGame(false);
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
