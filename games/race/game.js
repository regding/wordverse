import { createGameKit } from '../../shared/gamekit.js';
import { buildQuestion, comboMultiplier, formatScore } from '../../shared/engine.js';

const kit = createGameKit('race');
const $ = (id) => document.getElementById(id);
const DISTANCE = 1000;
const RIVAL_SPEED = 32;

const dom = {
  intro: $('screen-intro'),
  play: $('screen-play'),
  over: $('screen-over'),
  options: $('race-options'),
  pauseOverlay: $('pause-overlay'),
};

const state = {
  playing: false,
  paused: false,
  answered: false,
  finished: false,
  score: 0,
  combo: 0,
  maxCombo: 0,
  correct: 0,
  wrong: 0,
  playerDistance: 0,
  rivalDistance: 0,
  question: null,
  remaining: 12,
  duration: 12,
  bag: [],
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

function updateTrack() {
  const p = Math.max(0, Math.min(100, (state.playerDistance / DISTANCE) * 100));
  const r = Math.max(0, Math.min(100, (state.rivalDistance / DISTANCE) * 100));
  $('player-car').style.left = `${p}%`;
  $('rival-car').style.left = `${r}%`;
  $('hud-distance').textContent = `${Math.round(state.playerDistance)}m`;
  $('hud-rival').textContent = `${Math.round(state.rivalDistance)}m`;
  $('track-distance').textContent = `${Math.round(state.playerDistance)} / ${DISTANCE} m`;
  $('hud-score').textContent = formatScore(state.score);
  $('hud-combo').textContent = state.combo > 0 ? `${state.combo} · ×${comboMultiplier(state.combo)}` : '×1';
  $('race-timer').textContent = `${Math.max(0, state.remaining).toFixed(1)}s`;
}

function refillBag() {
  state.bag = kit.shuffle(kit.pool([1, 2]));
}

function nextQuestion() {
  if (!state.playing) return;
  state.answered = false;
  state.remaining = state.duration;
  if (state.bag.length === 0) refillBag();
  const word = state.bag.pop();
  const pool = kit.pool([1, 2]);
  state.question = buildQuestion(word, pool);
  $('race-word').textContent = word.en;
  dom.options.innerHTML = '';
  state.question.options.forEach((option, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'opt';
    button.textContent = option;
    button.addEventListener('click', () => chooseAnswer(index));
    dom.options.append(button);
  });
  $('race-q-label').textContent = '选择正确的中文释义 · 答对加速';
  updateTrack();
}

function chooseAnswer(index, { timeout = false } = {}) {
  if (!state.playing || state.paused || state.answered || state.finished || !state.question) return;
  state.answered = true;
  const buttons = [...dom.options.children];
  const question = state.question;
  const isCorrect = !timeout && index === question.answerIndex;

  if (isCorrect) {
    buttons[index]?.classList.add('correct');
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    state.correct += 1;
    const gain = 70 + state.combo * 4;
    state.playerDistance = Math.min(DISTANCE, state.playerDistance + gain);
    const points = Math.round((80 + gain * 2) * comboMultiplier(state.combo));
    state.score += points;
    kit.mistakes.removeMistake(question.word.en);
    kit.audio.correct(state.combo);
    $('player-car').classList.remove('boost');
    void $('player-car').offsetWidth;
    $('player-car').classList.add('boost');
    $('race-status').textContent = `加速 +${gain}m · +${formatScore(points)} 分`;
    updateTrack();

    if (state.playerDistance >= DISTANCE) {
      state.finished = true;
      setTimeout(() => endGame(true), 650);
    } else {
      setTimeout(() => {
        if (state.playing && !state.finished) nextQuestion();
      }, 520);
    }
  } else {
    state.wrong += 1;
    state.combo = 0;
    state.playerDistance = Math.max(0, state.playerDistance - 35);
    state.rivalDistance = Math.min(DISTANCE, state.rivalDistance + 40);
    buttons[question.answerIndex]?.classList.add('correct');
    if (!timeout && index >= 0) buttons[index]?.classList.add('wrong');
    kit.addMistake(question.word);
    kit.audio.wrong();
    $('race-status').textContent = '失误！后退 35m，对手额外前进 40m';
    updateTrack();
    if (state.rivalDistance >= DISTANCE) {
      state.finished = true;
      setTimeout(() => endGame(false), 700);
    } else {
      setTimeout(() => {
        if (state.playing && !state.finished) nextQuestion();
      }, 900);
    }
  }
}

function startGame() {
  kit.audio.unlock();
  state.playing = true;
  state.paused = false;
  state.answered = false;
  state.finished = false;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.correct = 0;
  state.wrong = 0;
  state.playerDistance = 0;
  state.rivalDistance = 0;
  state.remaining = 12;
  state.previousBest = kit.best();
  state.lastTs = performance.now();
  state.bag = [];
  dom.pauseOverlay.hidden = true;
  $('race-status').textContent = '比赛开始，答对就加速！';
  showScreen('play');
  updateTrack();
  nextQuestion();
  cancelAnimationFrame(state.raf);
  state.raf = requestAnimationFrame(loop);
}

function loop(ts) {
  if (!state.playing) return;
  const dt = state.lastTs ? Math.min(80, ts - state.lastTs) : 16;
  state.lastTs = ts;
  if (!state.paused) {
    state.rivalDistance = Math.min(DISTANCE, state.rivalDistance + (RIVAL_SPEED * dt) / 1000);
    if (!state.finished && state.rivalDistance >= DISTANCE) {
      state.finished = true;
      endGame(false);
      return;
    }
    if (!state.answered && !state.finished) {
      state.remaining = Math.max(0, state.remaining - dt / 1000);
      if (state.remaining <= 0) chooseAnswer(-1, { timeout: true });
    }
    updateTrack();
  }
  state.raf = requestAnimationFrame(loop);
}

function endGame(win) {
  if (!state.playing) return;
  state.playing = false;
  cancelAnimationFrame(state.raf);
  if (win) state.score += 1500 + Math.round(state.playerDistance);
  const newBest = state.score > state.previousBest && state.score > 0;
  kit.record({ score: state.score, correct: state.correct, wrong: state.wrong, maxCombo: state.maxCombo, won: win });
  if (win) kit.audio.victory(); else kit.audio.gameOver();
  $('over-score').textContent = formatScore(state.score);
  $('new-best').hidden = !newBest;
  $('over-distance').textContent = `${Math.round(state.playerDistance)}m`;
  $('over-correct').textContent = String(state.correct);
  const total = state.correct + state.wrong;
  $('over-acc').textContent = total > 0 ? `${Math.round((state.correct / total) * 100)}%` : '0%';
  $('over-combo').textContent = String(state.maxCombo);
  $('over-title').textContent = win ? '冲线！' : '被反超了';
  $('over-sub').textContent = win ? '你赢了这场词汇竞速。' : '对手先到终点，再踩一脚油门。';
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
  endGame(false);
});
kit.mountSound($('btn-sound'));

document.addEventListener('keydown', (event) => {
  if (!state.playing) return;
  const key = event.key;
  if (key >= '1' && key <= '4') {
    event.preventDefault();
    chooseAnswer(Number(key) - 1);
  } else if (key === ' ') {
    event.preventDefault();
    togglePause();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.playing && !state.paused) togglePause();
});

updateIntro();
