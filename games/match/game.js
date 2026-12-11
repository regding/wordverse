import { createGameKit } from '../../shared/gamekit.js';
import { comboMultiplier, formatScore } from '../../shared/engine.js';

const kit = createGameKit('match');
const $ = (id) => document.getElementById(id);

const dom = {
  intro: $('screen-intro'),
  play: $('screen-play'),
  over: $('screen-over'),
  board: $('board'),
  hint: $('board-hint'),
  score: $('hud-score'),
  combo: $('hud-combo'),
  round: $('hud-round'),
  pairs: $('hud-pairs'),
  time: $('hud-time'),
  fill: $('time-fill'),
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
  timeLeft: 90,
  round: 1,
  pairs: 0,
  first: null,
  lock: false,
  boardWords: [],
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

function setHint(text) {
  dom.hint.textContent = text;
}

function updateHud() {
  dom.score.textContent = formatScore(state.score);
  dom.combo.textContent = state.combo > 0 ? `${state.combo} · ×${comboMultiplier(state.combo)}` : '×1';
  dom.round.textContent = String(state.round);
  dom.pairs.textContent = `${state.pairs}/8`;
  dom.time.textContent = Math.max(0, state.timeLeft).toFixed(1);
  dom.fill.style.width = `${Math.max(0, Math.min(100, (state.timeLeft / 90) * 100))}%`;
  dom.fill.classList.toggle('low', state.timeLeft <= 15);
}

function buildBoard() {
  const words = kit.shuffle(kit.pool([1, 2])).slice(0, 8);
  state.boardWords = words;
  const cards = [];
  for (const word of words) {
    cards.push({ pair: word.en, kind: 'en', text: word.en, word });
    cards.push({ pair: word.en, kind: 'zh', text: word.zh, word });
  }
  const deck = kit.shuffle(cards);
  dom.board.innerHTML = '';
  state.first = null;
  state.lock = false;
  state.pairs = 0;
  for (const item of deck) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'card';
    button.dataset.pair = item.pair;
    button.dataset.kind = item.kind;
    button.setAttribute('aria-label', '未翻开的卡片');
    button.innerHTML = `
      <span class="card-inner">
        <span class="card-face card-back">?</span>
        <span class="card-face card-front ${item.kind === 'zh' ? 'zh' : ''}"></span>
      </span>`;
    button.querySelector('.card-front').textContent = item.text;
    button.addEventListener('click', () => flip(button));
    dom.board.append(button);
  }
  updateHud();
}

function flip(button) {
  if (!state.playing || state.paused || state.lock) return;
  if (button.classList.contains('flipped') || button.classList.contains('matched')) return;
  button.classList.add('flipped');
  kit.audio.unlock();
  kit.audio.click();

  if (!state.first) {
    state.first = button;
    setHint('再翻一张，找到它的另一半');
    return;
  }
  if (state.first === button) return;

  const second = button;
  state.lock = true;
  const isMatch = state.first.dataset.pair === second.dataset.pair && state.first.dataset.kind !== second.dataset.kind;

  if (isMatch) {
    state.first.classList.add('matched');
    second.classList.add('matched');
    state.first = null;
    state.pairs += 1;
    state.correct += 1;
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    const points = Math.round(100 * comboMultiplier(state.combo));
    state.score += points;
    state.timeLeft = Math.min(99, state.timeLeft + 1.5);
    kit.audio.correct(state.combo);
    setHint(`配对成功 +${points}${state.combo >= 5 ? ` · 连击 ×${comboMultiplier(state.combo)}` : ''}`);
    updateHud();

    if (state.pairs >= 8) {
      state.round += 1;
      state.timeLeft = Math.min(99, state.timeLeft + 12);
      setHint('词板清空！+12 秒，刷新词板');
      kit.toast('词板清空 · +12 秒');
      kit.audio.victory();
      setTimeout(() => {
        if (!state.playing) return;
        buildBoard();
        setHint('新词板来了，继续配对');
      }, 620);
    } else {
      state.lock = false;
    }
  } else {
    state.wrong += 1;
    state.combo = 0;
    state.timeLeft = Math.max(0, state.timeLeft - 1.5);
    state.first.classList.add('wrong');
    second.classList.add('wrong');
    kit.audio.wrong();
    setHint('不是一对，-1.5 秒');
    updateHud();
    setTimeout(() => {
      state.first?.classList.remove('flipped', 'wrong');
      second.classList.remove('flipped', 'wrong');
      state.first = null;
      state.lock = false;
      if (state.playing) setHint('继续找，记住刚才的位置');
    }, 700);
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
  state.timeLeft = 90;
  state.round = 1;
  state.previousBest = kit.best();
  state.lastTs = performance.now();
  dom.pauseOverlay.hidden = true;
  showScreen('play');
  buildBoard();
  setHint('点击两张卡片开始配对');
  updateHud();
  cancelAnimationFrame(state.raf);
  state.raf = requestAnimationFrame(loop);
}

function loop(ts) {
  const dt = state.lastTs ? Math.min(80, ts - state.lastTs) : 16;
  state.lastTs = ts;
  if (state.playing && !state.paused) {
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
  $('over-round').textContent = String(Math.max(0, state.round - 1));
  $('over-pairs').textContent = String(state.correct);
  $('over-combo').textContent = String(state.maxCombo);
  const total = state.correct + state.wrong;
  $('over-acc').textContent = total > 0 ? `${Math.round((state.correct / total) * 100)}%` : '0%';
  $('over-title').textContent = newBest ? '新纪录' : '时间到';
  $('over-sub').textContent = newBest ? '记忆超群，这个分数属于你。' : '记忆的极限，再来一次。';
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
  endGame();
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
