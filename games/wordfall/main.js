import { WORDS, WORDS_BY_TIER, WORD_COUNT } from '../../shared/words.js';
import {
  buildQuestion,
  bossHp,
  comboMultiplier,
  createDeck,
  accuracy,
  formatScore,
  GOLDEN_EVERY,
  isBossWave,
  questionDuration,
  scoreAnswer,
  tierChoicesForWave,
} from '../../shared/engine.js';
import { createStore } from '../../shared/storage.js';
import { createProgress } from '../../shared/progress.js';
import { createAudio } from '../../shared/audio.js';
import { createFx } from '../../shared/fx.js';

const $ = (id) => document.getElementById(id);

function getStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const store = createStore(getStorage());
const progress = createProgress(getStorage());
const settings = store.getSettings();
const audio = createAudio(settings.muted);
const fx = createFx($('fx'));

const dom = {
  menu: $('screen-menu'),
  game: $('screen-game'),
  over: $('screen-over'),
  menuCorrect: $('menu-correct'),
  menuAccuracy: $('menu-accuracy'),
  menuMistakes: $('menu-mistakes'),
  menuGames: $('menu-games'),
  menuWordCount: $('menu-word-count'),
  reviewCount: $('review-count'),
  reviewCleared: $('review-cleared'),
  reviewMode: $('mode-review'),
  soundMenu: $('btn-sound-menu'),
  helpMenu: $('btn-help-menu'),
  helpGame: $('btn-help-game'),
  helpDialog: $('help-dialog'),
  reset: $('btn-reset'),
  hudScore: $('hud-score'),
  hudCombo: $('hud-combo'),
  comboCell: $('combo-cell'),
  hudWave: $('hud-wave'),
  hudWaveLabel: $('hud-wave-label'),
  hudHearts: $('hud-hearts'),
  sprintTimer: $('sprint-timer'),
  sprintLeft: $('sprint-left'),
  bossBar: $('boss-bar'),
  bossHpText: $('boss-hp-text'),
  bossFill: $('boss-fill'),
  arena: $('arena'),
  meteor: $('meteor'),
  wordText: $('word-text'),
  wordHint: $('word-hint'),
  timerFill: $('timer-fill'),
  options: $('options'),
  floatScore: $('float-score'),
  feedbackTag: $('feedback-tag'),
  freezeBtn: $('btn-freeze'),
  hintBtn: $('btn-hint'),
  freezeCount: $('freeze-count'),
  hintCount: $('hint-count'),
  speakBtn: $('btn-speak'),
  pauseBtn: $('btn-pause'),
  pauseOverlay: $('pause-overlay'),
  resumeBtn: $('btn-resume'),
  quitBtn: $('btn-quit'),
  overEyebrow: $('over-eyebrow'),
  overTitle: $('over-title'),
  overSub: $('over-sub'),
  overScore: $('over-score'),
  newBest: $('new-best'),
  overWave: $('over-wave'),
  overAcc: $('over-acc'),
  overCombo: $('over-combo'),
  overCorrect: $('over-correct'),
  reviewBlock: $('review-block'),
  overMistakes: $('over-mistakes'),
  againBtn: $('btn-again'),
  menuBtn: $('btn-menu'),
  toast: $('toast'),
};

const state = {
  mode: null,
  status: 'idle',
  paused: false,
  score: 0,
  combo: 0,
  maxCombo: 0,
  hearts: 3,
  heartSlots: 3,
  wave: 1,
  waveCorrect: 0,
  correct: 0,
  wrong: 0,
  question: null,
  duration: 0,
  remaining: 0,
  elapsed: 0,
  questionNumber: 0,
  golden: false,
  boss: { active: false, hp: 0, maxHp: 0 },
  abilities: { freeze: 1, hint: 1 },
  frozenUntil: 0,
  sprintLeft: 60,
  reviewQueue: [],
  reviewCleared: 0,
  sessionMistakes: new Map(),
  bags: {},
  lastTs: 0,
  pendingTimer: null,
  demoTimer: null,
  demo: false,
  answered: false,
};

let toastTimer = null;
let feedbackTimer = null;
let floatTimer = null;
let freezeTimer = null;

function clearPending() {
  if (state.pendingTimer) {
    clearTimeout(state.pendingTimer);
    state.pendingTimer = null;
  }
  if (state.demoTimer) {
    clearTimeout(state.demoTimer);
    state.demoTimer = null;
  }
}

function showScreen(name) {
  for (const [key, el] of [['menu', dom.menu], ['game', dom.game], ['over', dom.over]]) {
    el.classList.toggle('is-active', key === name);
  }
  document.body.classList.toggle('playing', name === 'game');
  if (name === 'menu' && state.status !== 'playing') state.status = 'idle';
  if (name === 'menu') renderMenu();
}

function renderMenu() {
  const stats = store.getStats();
  const records = store.getRecords();
  const mistakes = store.getMistakes();
  const total = stats.correct + stats.wrong;

  dom.menuWordCount.textContent = String(WORD_COUNT);
  dom.menuCorrect.textContent = formatScore(stats.correct);
  dom.menuAccuracy.textContent = total > 0 ? `${Math.round((stats.correct / total) * 100)}%` : '—';
  dom.menuMistakes.textContent = String(mistakes.length);
  dom.menuGames.textContent = formatScore(stats.games);
  dom.reviewCount.textContent = String(mistakes.length);
  dom.reviewCleared.textContent = String(records.review.cleared);
  dom.reviewMode.classList.toggle('is-empty', mistakes.length === 0);

  const best = {
    'campaign-score': records.campaign.bestScore,
    'campaign-wave': records.campaign.bestWave,
    'sprint-score': records.sprint.bestScore,
    'sprint-combo': records.sprint.bestCombo,
  };
  for (const el of document.querySelectorAll('[data-best]')) {
    const value = best[el.dataset.best];
    el.textContent = value === undefined ? '0' : formatScore(value);
  }

  setMutedUI();
}

function setMutedUI() {
  const muted = audio.isMuted();
  dom.soundMenu.textContent = muted ? '🔇' : '🔊';
  dom.soundMenu.setAttribute('aria-label', muted ? '开启音效' : '静音');
}

function toast(message) {
  clearTimeout(toastTimer);
  dom.toast.textContent = message;
  dom.toast.classList.add('show');
  toastTimer = setTimeout(() => dom.toast.classList.remove('show'), 2200);
}

function feedback(message) {
  clearTimeout(feedbackTimer);
  dom.feedbackTag.textContent = message;
  dom.feedbackTag.classList.remove('show');
  void dom.feedbackTag.offsetWidth;
  dom.feedbackTag.classList.add('show');
  feedbackTimer = setTimeout(() => dom.feedbackTag.classList.remove('show'), 1150);
}

function floatText(message, bad = false) {
  clearTimeout(floatTimer);
  dom.floatScore.textContent = message;
  dom.floatScore.classList.remove('pop', 'bad');
  void dom.floatScore.offsetWidth;
  dom.floatScore.classList.add('pop');
  if (bad) dom.floatScore.classList.add('bad');
  floatTimer = setTimeout(() => dom.floatScore.classList.remove('pop', 'bad'), 950);
}

function shakeArena() {
  dom.arena.classList.remove('shake');
  void dom.arena.offsetWidth;
  dom.arena.classList.add('shake');
  setTimeout(() => dom.arena.classList.remove('shake'), 480);
}

function meteorCenter() {
  const rect = dom.meteor.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function explode(color = '167, 139, 250', count = 65) {
  const { x, y } = meteorCenter();
  fx.burst(x, y, { color, count, power: 1.05 });
  fx.shockwave(x, y, { color, radius: 210 });
}

function speak(word) {
  if (!('speechSynthesis' in window)) {
    toast('当前浏览器不支持语音朗读');
    return;
  }
  try {
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = 'en-US';
    utterance.rate = 0.88;
    utterance.pitch = 1;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  } catch {
    toast('朗读失败，请检查系统语音');
  }
}

function renderHearts() {
  if (state.mode === 'sprint') {
    dom.hudHearts.hidden = true;
    return;
  }
  dom.hudHearts.hidden = false;
  state.heartSlots = Math.max(3, state.heartSlots, state.hearts);
  dom.hudHearts.innerHTML = '';
  for (let i = 0; i < state.heartSlots; i += 1) {
    const heart = document.createElement('i');
    heart.textContent = '♥';
    if (i >= state.hearts) heart.className = 'lost';
    dom.hudHearts.append(heart);
  }
}

function updateHud() {
  dom.hudScore.textContent = formatScore(state.score);
  const multiplier = comboMultiplier(state.combo);
  dom.hudCombo.textContent = state.combo > 0 ? `${state.combo} · ×${multiplier}` : '×1';
  dom.comboCell.classList.toggle('hot', state.combo >= 5);
  dom.hudWave.textContent = state.mode === 'review' ? '复习' : String(state.wave);
  dom.hudWaveLabel.textContent = state.mode === 'review' ? '模式' : state.boss.active ? 'BOSS' : '波次';
  dom.sprintTimer.hidden = state.mode !== 'sprint';
  dom.sprintLeft.textContent = state.sprintLeft.toFixed(1);
  dom.bossBar.hidden = !state.boss.active;
  renderHearts();
}

function updateBoss() {
  if (!state.boss.active) {
    dom.bossBar.hidden = true;
    return;
  }
  dom.bossBar.hidden = false;
  dom.bossHpText.textContent = `${state.boss.hp} / ${state.boss.maxHp}`;
  dom.bossFill.style.width = `${Math.max(0, (state.boss.hp / state.boss.maxHp) * 100)}%`;
}

function updateAbilityButtons() {
  dom.freezeCount.textContent = String(state.abilities.freeze);
  dom.hintCount.textContent = String(state.abilities.hint);
  const locked = state.status !== 'playing' || state.paused || state.answered;
  dom.freezeBtn.disabled = locked || state.abilities.freeze <= 0;
  dom.hintBtn.disabled = locked || state.abilities.hint <= 0;
  dom.freezeBtn.classList.toggle('frozen', performance.now() < state.frozenUntil);
}

function updateTimerVisual() {
  const ratio = state.duration > 0 ? Math.max(0, Math.min(1, state.remaining / state.duration)) : 0;
  dom.timerFill.style.width = `${ratio * 100}%`;
  dom.timerFill.classList.toggle('low', ratio <= 0.3);
  dom.meteor.style.setProperty('--fall', (1 - ratio).toFixed(4));
}

function drawWord(tiers) {
  const tier = tiers[Math.floor(Math.random() * tiers.length)];
  if (!state.bags[tier] || state.bags[tier].length === 0) {
    state.bags[tier] = createDeck(WORDS_BY_TIER[tier]);
  }
  return state.bags[tier].pop();
}

function startGame(mode) {
  audio.unlock();
  clearPending();

  if (mode === 'review') {
    const mistakes = store.getMistakes();
    if (mistakes.length === 0) {
      toast('错词本是空的，先去远征或冲刺吧');
      return;
    }
    state.reviewQueue = mistakes.map((item) => ({ en: item.en, zh: item.zh, tier: item.tier }));
  } else {
    state.reviewQueue = [];
  }

  state.mode = mode;
  state.status = 'playing';
  state.paused = false;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.hearts = mode === 'sprint' ? 0 : 3;
  state.heartSlots = mode === 'sprint' ? 0 : 3;
  state.wave = 1;
  state.waveCorrect = 0;
  state.correct = 0;
  state.wrong = 0;
  state.question = null;
  state.duration = 0;
  state.remaining = 0;
  state.elapsed = 0;
  state.questionNumber = 0;
  state.golden = false;
  state.boss = { active: false, hp: 0, maxHp: 0 };
  state.abilities = { freeze: 1, hint: 1 };
  state.frozenUntil = 0;
  state.sprintLeft = 60;
  state.reviewCleared = 0;
  state.sessionMistakes = new Map();
  state.bags = {};
  state.answered = false;
  state.lastTs = performance.now();

  dom.bossBar.hidden = true;
  dom.speakBtn.disabled = false;
  dom.pauseOverlay.hidden = true;
  dom.pauseBtn.disabled = false;
  dom.options.innerHTML = '';
  dom.freezeBtn.classList.remove('frozen');

  showScreen('game');
  updateHud();
  updateAbilityButtons();
  nextQuestion();
}

function nextQuestion() {
  if (state.status !== 'playing') return;

  if (state.mode === 'review' && state.reviewQueue.length === 0) {
    endGame('review-clear');
    return;
  }

  state.answered = false;
  state.questionNumber += 1;
  state.golden = state.mode !== 'review' && state.questionNumber % GOLDEN_EVERY === 0;

  let word;
  let pool;

  if (state.mode === 'review') {
    const entry = state.reviewQueue[Math.floor(Math.random() * state.reviewQueue.length)];
    word = { en: entry.en, zh: entry.zh, tier: entry.tier || 1 };
    pool = WORDS_BY_TIER[word.tier] || WORDS;
  } else {
    const tiers = tierChoicesForWave(state.wave);
    word = drawWord(tiers);
    pool = tiers.flatMap((tier) => WORDS_BY_TIER[tier]);
  }

  state.question = buildQuestion(word, pool);
  state.duration = questionDuration(state.wave, state.mode);
  state.elapsed = 0;
  state.remaining = state.duration;
  state.frozenUntil = 0;

  dom.wordText.textContent = word.en;
  dom.wordHint.textContent = state.golden
    ? '金流星 · 双倍分数'
    : state.boss.active
      ? '击破虚空吞噬者'
      : state.mode === 'review'
        ? '从错词本里救回它'
        : '选择正确的中文释义';
  dom.meteor.classList.toggle('golden', state.golden);
  dom.meteor.style.setProperty('--fall', '0');
  dom.timerFill.style.width = '100%';
  dom.timerFill.classList.remove('low');
  dom.options.innerHTML = '';

  state.question.options.forEach((option, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'opt';
    button.dataset.index = String(index);
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = String(index + 1);
    const text = document.createElement('span');
    text.textContent = option;
    button.append(num, text);
    button.addEventListener('click', () => chooseAnswer(index));
    dom.options.append(button);
  });

  updateHud();
  updateBoss();
  updateAbilityButtons();

  if (state.demo) {
    clearTimeout(state.demoTimer);
    state.demoTimer = setTimeout(() => {
      if (state.status === 'playing' && !state.paused && !state.answered && state.question) {
        chooseAnswer(state.question.answerIndex);
      }
    }, 900);
  }
}

function chooseAnswer(index, { timeout = false } = {}) {
  if (state.status !== 'playing' || state.paused || state.answered || !state.question) return;

  state.answered = true;
  clearTimeout(state.demoTimer);
  state.demoTimer = null;

  const question = state.question;
  const buttons = [...dom.options.children];
  const isCorrect = !timeout && index === question.answerIndex;

  if (isCorrect) {
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    const result = scoreAnswer({
      remaining: state.remaining,
      duration: state.duration,
      combo: state.combo,
      golden: state.golden,
    });
    state.score += result.points;
    state.correct += 1;

    buttons[index]?.classList.add('correct');
    audio.correct(state.combo);
    audio.explode();
    explode(state.golden ? '251, 191, 36' : '52, 211, 153', state.golden ? 90 : 65);
    floatText(`+${formatScore(result.points)}`);

    if (state.golden) {
      feedback(`金流星 · 双倍分数 ×${result.multiplier}`);
    } else if (state.combo % 5 === 0) {
      feedback(`连击 ${state.combo} · 分数 ×${comboMultiplier(state.combo)}`);
    }

    if (state.combo > 0 && state.combo % 15 === 0) {
      state.abilities.hint = Math.min(3, state.abilities.hint + 1);
      toast('灵感充能 +1');
    }

    let ending = false;
    if (state.mode === 'review') {
      store.removeMistake(question.word.en);
      state.reviewQueue = state.reviewQueue.filter((item) => item.en !== question.word.en);
      state.reviewCleared += 1;
      if (state.reviewQueue.length === 0) {
        ending = true;
        state.pendingTimer = setTimeout(() => endGame('review-clear'), 760);
      }
    } else if (state.boss.active) {
      damageBoss();
    } else {
      state.waveCorrect += 1;
      if (state.waveCorrect >= 10) advanceWave();
    }

    if (!ending) {
      state.pendingTimer = setTimeout(() => {
        state.pendingTimer = null;
        nextQuestion();
      }, 620);
    }
  } else {
    state.wrong += 1;
    state.combo = 0;

    if (!timeout && index >= 0) buttons[index]?.classList.add('wrong');
    buttons[question.answerIndex]?.classList.add('correct');

    store.addMistake(question.word);
    if (!state.sessionMistakes.has(question.word.en)) {
      state.sessionMistakes.set(question.word.en, question.word);
    }

    audio.wrong();
    shakeArena();
    explode('251, 113, 133', 38);
    floatText(timeout ? '超时' : '−1 ♥', true);

    let ending = false;
    if (state.mode === 'sprint') {
      state.sprintLeft = Math.max(0, state.sprintLeft - 3);
      toast('答错，剩余时间 −3 秒');
      if (state.sprintLeft <= 0) {
        ending = true;
        state.pendingTimer = setTimeout(() => endGame('time'), 1200);
      }
    } else {
      state.hearts = Math.max(0, state.hearts - 1);
      if (state.hearts === 0) {
        ending = true;
        state.pendingTimer = setTimeout(() => endGame('hearts'), 1350);
      }
    }

    feedback(timeout ? '超时！正确答案已标出' : '答错了，记住它');
    if (!ending) {
      state.pendingTimer = setTimeout(() => {
        state.pendingTimer = null;
        nextQuestion();
      }, 1450);
    }
  }

  updateHud();
  updateBoss();
  updateAbilityButtons();
}

function damageBoss() {
  if (!state.boss.active) return;
  state.boss.hp = Math.max(0, state.boss.hp - 1);
  updateBoss();

  if (state.boss.hp === 0) {
    state.boss.active = false;
    dom.bossBar.hidden = true;
    state.hearts = Math.min(5, state.hearts + 1);
    state.abilities.freeze = Math.min(3, state.abilities.freeze + 1);
    state.wave += 1;
    state.waveCorrect = 0;
    const bonus = 500 * comboMultiplier(state.combo);
    state.score += bonus;
    feedback('BOSS 击破！回复 1 ♥ · 冻结 +1');
    floatText(`+${formatScore(bonus)}`);
    audio.bossDown();
    explode('251, 191, 36', 120);
    dom.arena.classList.add('win-flash');
    setTimeout(() => dom.arena.classList.remove('win-flash'), 520);
  } else {
    audio.click();
  }
}

function advanceWave() {
  state.wave += 1;
  state.waveCorrect = 0;
  if (state.mode === 'campaign' && isBossWave(state.wave)) {
    activateBoss();
  } else {
    feedback(`第 ${state.wave} 波 · 速度提升`);
  }
}

function activateBoss() {
  state.boss = { active: true, hp: bossHp(state.wave), maxHp: bossHp(state.wave) };
  dom.bossBar.hidden = false;
  updateBoss();
  updateHud();
  feedback('BOSS 波 · 虚空吞噬者降临');
  audio.boss();
  fx.shockwave(window.innerWidth / 2, window.innerHeight * 0.3, { color: '251, 113, 133', radius: 280 });
}

function useFreeze() {
  if (state.status !== 'playing' || state.paused || state.answered || state.abilities.freeze <= 0) return;
  if (performance.now() < state.frozenUntil) return;
  state.abilities.freeze -= 1;
  state.frozenUntil = performance.now() + 4000;
  audio.freeze();
  const { x, y } = meteorCenter();
  fx.shockwave(x, y, { color: '34, 211, 238', radius: 180 });
  feedback('时间冻结 4 秒');
  updateAbilityButtons();
  clearTimeout(freezeTimer);
  freezeTimer = setTimeout(() => {
    dom.freezeBtn.classList.remove('frozen');
    updateAbilityButtons();
  }, 4000);
}

function useHint() {
  if (state.status !== 'playing' || state.paused || state.answered || state.abilities.hint <= 0 || !state.question) return;
  const wrong = [...dom.options.children]
    .map((button, index) => ({ button, index }))
    .filter(({ index, button }) => index !== state.question.answerIndex && !button.classList.contains('dimmed'));
  wrong.sort(() => Math.random() - 0.5).slice(0, 2).forEach(({ button }) => {
    button.classList.add('dimmed');
    button.disabled = true;
  });
  state.abilities.hint -= 1;
  audio.hint();
  feedback('灵感：排除两个干扰项');
  updateAbilityButtons();
}

function setPaused(paused) {
  if (state.status !== 'playing') return;
  state.paused = paused;
  dom.pauseOverlay.hidden = !paused;
  dom.pauseBtn.disabled = paused;
  if (!paused) state.lastTs = performance.now();
  updateAbilityButtons();
}

function loop(ts) {
  const dt = state.lastTs ? Math.min(80, ts - state.lastTs) : 16;
  state.lastTs = ts;

  if (state.status === 'playing' && !state.paused && !state.answered) {
    const frozen = performance.now() < state.frozenUntil;
    if (!frozen) {
      if (state.mode === 'sprint') {
        state.sprintLeft = Math.max(0, state.sprintLeft - dt / 1000);
        dom.sprintLeft.textContent = state.sprintLeft.toFixed(1);
        if (state.sprintLeft <= 0) {
          endGame('time');
          requestAnimationFrame(loop);
          return;
        }
      }
      state.elapsed += dt;
      state.remaining = Math.max(0, state.duration - state.elapsed / 1000);
      updateTimerVisual();
      if (state.remaining <= 0) chooseAnswer(-1, { timeout: true });
    }
  }

  requestAnimationFrame(loop);
}

function endGame(reason) {
  if (state.status !== 'playing') return;
  state.status = 'gameover';
  clearPending();
  state.paused = false;
  dom.pauseOverlay.hidden = true;
  dom.pauseBtn.disabled = false;

  const records = store.getRecords();
  const previousBest = state.mode === 'sprint' ? records.sprint.bestScore : records.campaign.bestScore;
  let newBest = false;
  const patch = {};

  if (state.mode === 'campaign') {
    newBest = state.score > previousBest && state.score > 0;
    patch.campaign = {
      bestScore: Math.max(previousBest, state.score),
      bestWave: Math.max(records.campaign.bestWave, state.wave),
    };
  } else if (state.mode === 'sprint') {
    newBest = state.score > previousBest && state.score > 0;
    patch.sprint = {
      bestScore: Math.max(previousBest, state.score),
      bestCombo: Math.max(records.sprint.bestCombo, state.maxCombo),
    };
  } else {
    patch.review = { cleared: records.review.cleared + state.reviewCleared };
  }

  store.saveRecords(patch);
  store.addStats({
    correct: state.correct,
    wrong: state.wrong,
    games: 1,
    maxCombo: state.maxCombo,
  });
  progress.record('wordfall', {
    score: state.score,
    correct: state.correct,
    wrong: state.wrong,
    maxCombo: state.maxCombo,
    won: reason === 'review-clear',
  });

  renderOver(reason, newBest);
  showScreen('over');

  if (reason === 'review-clear') {
    audio.victory();
  } else {
    audio.gameOver();
  }
}

function renderOver(reason, newBest) {
  const accuracyValue = accuracy(state.correct, state.wrong);
  const isReview = state.mode === 'review';
  const titles = {
    campaign: reason === 'quit' ? ['远征中止', '这次先到这里，星球还在等你。'] : ['星域失守', '流星击穿了最后一道防线。'],
    sprint: reason === 'quit' ? ['冲刺中止', '下次一定刷新纪录。'] : ['时间到', '六十秒结束，再来一次刷新纪录。'],
    review:
      reason === 'review-clear'
        ? ['错词清空', '记忆黑洞已被点亮，这些词归你了。']
        : reason === 'quit'
          ? ['复习中止', '还有错词留在黑洞里。']
          : ['复习结束', '还有错词没救回来，再试一次。'],
  };
  const [title, sub] = titles[state.mode] || ['本局结束', ''];
  const eyebrows = { campaign: 'Run Complete', sprint: 'Sprint Complete', review: 'Review Complete' };

  dom.overEyebrow.textContent = eyebrows[state.mode] || 'Run Complete';
  dom.overTitle.textContent = title;
  dom.overSub.textContent = sub;
  dom.overScore.textContent = formatScore(state.score);
  dom.newBest.hidden = !newBest;
  dom.overWave.textContent = isReview ? '—' : String(state.wave);
  dom.overAcc.textContent = `${accuracyValue}%`;
  dom.overCombo.textContent = String(state.maxCombo);
  dom.overCorrect.textContent = String(state.correct);

  dom.overMistakes.innerHTML = '';
  const mistakes = [...state.sessionMistakes.values()].slice(0, 8);
  dom.reviewBlock.hidden = mistakes.length === 0;
  for (const word of mistakes) {
    const item = document.createElement('li');
    const en = document.createElement('b');
    en.textContent = word.en;
    const zh = document.createElement('span');
    zh.textContent = word.zh;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = '🔊';
    button.setAttribute('aria-label', `朗读 ${word.en}`);
    button.addEventListener('click', () => speak(word.en));
    item.append(en, zh, button);
    dom.overMistakes.append(item);
  }

  const noReviewLeft = isReview && store.getMistakeCount() === 0;
  dom.againBtn.disabled = noReviewLeft;
  dom.againBtn.textContent = isReview ? (noReviewLeft ? '错词已清空' : '继续复习') : '再来一局';
}

function openHelp() {
  if (typeof dom.helpDialog.showModal === 'function') {
    if (!dom.helpDialog.open) dom.helpDialog.showModal();
  } else {
    toast('答题规则：选对中文释义，别让流星落地。');
  }
}

function togglePause() {
  if (state.status !== 'playing') return;
  setPaused(!state.paused);
}

// ---------- Events ----------

for (const card of document.querySelectorAll('.mode-card')) {
  card.addEventListener('click', () => startGame(card.dataset.mode));
}

dom.helpMenu.addEventListener('click', openHelp);
dom.helpGame.addEventListener('click', openHelp);
dom.helpDialog.addEventListener('click', (event) => {
  if (event.target === dom.helpDialog) dom.helpDialog.close();
});

dom.soundMenu.addEventListener('click', () => {
  audio.unlock();
  const muted = audio.toggle();
  store.saveSettings({ muted });
  setMutedUI();
  if (!muted) audio.click();
});

dom.reset.addEventListener('click', () => {
  const confirmed = window.confirm('确定清空所有本地成绩、错词本和设置吗？此操作不可撤销。');
  if (!confirmed) return;
  store.resetAll();
  audio.setMuted(false);
  store.saveSettings({ muted: false });
  renderMenu();
  toast('本地存档已清空');
});

dom.pauseBtn.addEventListener('click', togglePause);
dom.resumeBtn.addEventListener('click', () => setPaused(false));
dom.quitBtn.addEventListener('click', () => endGame('quit'));
dom.freezeBtn.addEventListener('click', useFreeze);
dom.hintBtn.addEventListener('click', useHint);
dom.speakBtn.addEventListener('click', () => {
  if (state.question) speak(state.question.word.en);
});
dom.againBtn.addEventListener('click', () => startGame(state.mode || 'campaign'));
dom.menuBtn.addEventListener('click', () => showScreen('menu'));

document.addEventListener('keydown', (event) => {
  if (dom.helpDialog.open) return;
  const key = event.key;

  if (state.status === 'playing') {
    if (key >= '1' && key <= '4') {
      event.preventDefault();
      chooseAnswer(Number(key) - 1);
      return;
    }
    if (key === 'f' || key === 'F') {
      event.preventDefault();
      useFreeze();
      return;
    }
    if (key === 'h' || key === 'H') {
      event.preventDefault();
      useHint();
      return;
    }
    if (key === ' ' || key === 'Escape') {
      event.preventDefault();
      togglePause();
      return;
    }
    if (key === 'm' || key === 'M') {
      dom.soundMenu.click();
    }
  } else if (state.status === 'gameover') {
    if (key === 'Enter' && !dom.againBtn.disabled) startGame(state.mode);
    if (key === 'Escape') showScreen('menu');
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.status === 'playing' && !state.paused) {
    setPaused(true);
  }
});

// ---------- Boot ----------

renderMenu();
updateAbilityButtons();
showScreen('menu');
requestAnimationFrame(loop);

const params = new URLSearchParams(window.location.search);
if (params.get('demo') === '1') {
  state.demo = true;
  startGame('campaign');
}

document.body.dataset.appReady = '1';

// 供本地冒烟测试和调试读取；不影响正常游玩。
window.__wordfall = {
  version: '1.0.0',
  startGame,
  chooseAnswer,
  useFreeze,
  useHint,
  speak,
  getState: () => ({
    screen: dom.game.classList.contains('is-active') ? 'game' : dom.over.classList.contains('is-active') ? 'over' : 'menu',
    status: state.status,
    mode: state.mode,
    score: state.score,
    combo: state.combo,
    maxCombo: state.maxCombo,
    hearts: state.hearts,
    wave: state.wave,
    correct: state.correct,
    wrong: state.wrong,
    golden: state.golden,
    bossActive: state.boss.active,
    abilities: { ...state.abilities },
    sprintLeft: state.sprintLeft,
    remaining: state.remaining,
    duration: state.duration,
    reviewCleared: state.reviewCleared,
    word: state.question?.word.en || null,
    options: state.question?.options || [],
    answerIndex: state.question?.answerIndex ?? -1,
    mistakes: state.sessionMistakes.size,
    reviewLeft: state.reviewQueue.length,
  }),
};
