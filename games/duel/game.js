import { createGameKit } from '../../shared/gamekit.js';
import { buildQuestion, comboMultiplier, formatScore } from '../../shared/engine.js';

const kit = createGameKit('duel');
const $ = (id) => document.getElementById(id);

const ENEMIES = [
  { name: '迷雾史莱姆', emoji: '👾', hp: 36, attack: 10, tier: 1 },
  { name: '词根石像', emoji: '🗿', hp: 54, attack: 13, tier: 2 },
  { name: '虚空词龙', emoji: '🐉', hp: 72, attack: 16, tier: 3 },
];

const dom = {
  intro: $('screen-intro'),
  play: $('screen-play'),
  over: $('screen-over'),
  options: $('options'),
  playerFighter: document.querySelector('.player-fighter'),
  enemyFighter: $('enemy-fighter'),
  pauseOverlay: $('pause-overlay'),
};

const state = {
  playing: false,
  paused: false,
  answered: false,
  score: 0,
  combo: 0,
  maxCombo: 0,
  correct: 0,
  wrong: 0,
  playerHp: 60,
  playerMaxHp: 60,
  enemyIndex: 0,
  enemyHp: 36,
  enemiesDefeated: 0,
  question: null,
  turn: 0,
  duration: 20,
  remaining: 20,
  lastTs: 0,
  raf: 0,
  previousBest: 0,
  heavy: false,
  charges: { heavy: 2, heal: 1, insight: 1 },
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

function currentEnemy() {
  return ENEMIES[state.enemyIndex];
}

function setEnemy(index) {
  state.enemyIndex = index;
  const enemy = currentEnemy();
  state.enemyHp = enemy.hp;
  $('enemy-name').textContent = enemy.name;
  $('enemy-avatar').textContent = enemy.emoji;
  $('enemy-avatar').classList.remove('hit');
  updateHp();
}

function updateHp() {
  const enemy = currentEnemy();
  $('player-hp-fill').style.width = `${Math.max(0, (state.playerHp / state.playerMaxHp) * 100)}%`;
  $('player-hp-text').textContent = `${Math.max(0, state.playerHp)} / ${state.playerMaxHp}`;
  $('enemy-hp-fill').style.width = `${Math.max(0, (state.enemyHp / enemy.hp) * 100)}%`;
  $('enemy-hp-text').textContent = `${Math.max(0, state.enemyHp)} / ${enemy.hp}`;
}

function updateHud() {
  $('hud-score').textContent = formatScore(state.score);
  $('hud-combo').textContent = state.combo > 0 ? `${state.combo} · ×${comboMultiplier(state.combo)}` : '×1';
  $('hud-enemy').textContent = `${state.enemyIndex + 1}/3`;
  $('hud-heavy').hidden = !state.heavy;
  $('question-timer').textContent = `${Math.max(0, state.remaining).toFixed(1)}s`;
}

function updateAbilities() {
  $('heavy-count').textContent = String(state.charges.heavy);
  $('heal-count').textContent = String(state.charges.heal);
  $('insight-count').textContent = String(state.charges.insight);
  const locked = !state.playing || state.paused || state.answered;
  $('btn-heavy').disabled = locked || state.charges.heavy <= 0;
  $('btn-heal').disabled = locked || state.charges.heal <= 0 || state.playerHp >= state.playerMaxHp;
  $('btn-insight').disabled = locked || state.charges.insight <= 0;
  $('btn-heavy').classList.toggle('armed', state.heavy);
}

function floatDamage(side, text, heal = false) {
  const el = document.createElement('div');
  el.className = `damage-float${heal ? ' heal' : ''}`;
  el.textContent = text;
  el.style.left = side === 'player' ? '20%' : '76%';
  el.style.top = '42%';
  $('damage-layer').append(el);
  setTimeout(() => el.remove(), 1000);
}

function animateAttack(side) {
  const fighter = side === 'player' ? dom.playerFighter : dom.enemyFighter;
  fighter.classList.remove('attack');
  void fighter.offsetWidth;
  fighter.classList.add('attack');
  setTimeout(() => fighter.classList.remove('attack'), 460);
}

function nextQuestion() {
  if (!state.playing) return;
  state.answered = false;
  state.turn += 1;
  state.remaining = state.duration;
  const enemy = currentEnemy();
  const word = kit.pick([enemy.tier]);
  const pool = kit.pool([enemy.tier]);
  state.question = buildQuestion(word, pool);
  $('question-word').textContent = word.en;
  $('question-tier').textContent = `TIER ${enemy.tier} · 回合 ${state.turn}`;
  dom.options.innerHTML = '';
  state.question.options.forEach((option, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'opt';
    button.textContent = option;
    button.addEventListener('click', () => chooseAnswer(index));
    dom.options.append(button);
  });
  $('duel-log').textContent = '选择正确的中文释义出招';
  updateHud();
  updateAbilities();
}

function chooseAnswer(index, { timeout = false } = {}) {
  if (!state.playing || state.paused || state.answered || !state.question) return;
  state.answered = true;
  const buttons = [...dom.options.children];
  const question = state.question;
  const isCorrect = !timeout && index === question.answerIndex;

  if (isCorrect) {
    buttons[index]?.classList.add('correct');
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    state.correct += 1;
    let damage = 10 + state.combo * 2;
    if (state.heavy) {
      damage = Math.round(damage * 2.5);
      state.heavy = false;
    }
    const points = Math.round((80 + damage * 8) * comboMultiplier(state.combo));
    state.score += points;
    state.enemyHp = Math.max(0, state.enemyHp - damage);
    kit.mistakes.removeMistake(question.word.en);
    kit.audio.correct(state.combo);
    animateAttack('player');
    floatDamage('enemy', `-${damage}`);
    $('duel-log').textContent = `你造成 ${damage} 点伤害 · +${formatScore(points)} 分`;
    updateHp();
    updateHud();
    updateAbilities();

    if (state.enemyHp <= 0) {
      state.enemiesDefeated += 1;
      state.score += 500;
      state.playerHp = Math.min(state.playerMaxHp, state.playerHp + 12);
      floatDamage('player', '+12', true);
      kit.toast(`击败 ${currentEnemy().name} · +500`);
      kit.audio.bossDown();
      setTimeout(() => {
        if (!state.playing) return;
        if (state.enemyIndex >= ENEMIES.length - 1) {
          endGame(true);
        } else {
          setEnemy(state.enemyIndex + 1);
          kit.toast(`${currentEnemy().name} 登场`);
          nextQuestion();
        }
      }, 1050);
    } else {
      setTimeout(() => {
        if (state.playing) nextQuestion();
      }, 900);
    }
  } else {
    state.wrong += 1;
    state.combo = 0;
    buttons[question.answerIndex]?.classList.add('correct');
    if (!timeout && index >= 0) buttons[index]?.classList.add('wrong');
    const damage = currentEnemy().attack;
    state.playerHp = Math.max(0, state.playerHp - damage);
    kit.addMistake(question.word);
    kit.audio.wrong();
    animateAttack('enemy');
    floatDamage('player', `-${damage}`);
    $('duel-log').textContent = `${currentEnemy().name} 反击，造成 ${damage} 点伤害`;
    updateHp();
    updateHud();
    updateAbilities();
    setTimeout(() => {
      if (!state.playing) return;
      if (state.playerHp <= 0) endGame(false);
      else nextQuestion();
    }, 1100);
  }
}

function useHeavy() {
  if (!state.playing || state.paused || state.answered || state.charges.heavy <= 0) return;
  state.charges.heavy -= 1;
  state.heavy = true;
  kit.audio.click();
  $('duel-log').textContent = '重击就绪：下一次答对造成 2.5 倍伤害';
  updateHud();
  updateAbilities();
}

function useHeal() {
  if (!state.playing || state.paused || state.answered || state.charges.heal <= 0 || state.playerHp >= state.playerMaxHp) return;
  state.charges.heal -= 1;
  state.playerHp = Math.min(state.playerMaxHp, state.playerHp + 25);
  kit.audio.hint();
  floatDamage('player', '+25', true);
  $('duel-log').textContent = '你喝下词药，恢复 25 点生命';
  updateHp();
  updateAbilities();
}

function useInsight() {
  if (!state.playing || state.paused || state.answered || state.charges.insight <= 0 || !state.question) return;
  const wrong = [...dom.options.children]
    .map((button, index) => ({ button, index }))
    .filter(({ index, button }) => index !== state.question.answerIndex && !button.classList.contains('dimmed'));
  wrong.sort(() => Math.random() - 0.5).slice(0, 2).forEach(({ button }) => {
    button.classList.add('dimmed');
    button.disabled = true;
  });
  state.charges.insight -= 1;
  kit.audio.hint();
  $('duel-log').textContent = '洞察：两个错误选项被排除';
  updateAbilities();
}

function startGame() {
  kit.audio.unlock();
  state.playing = true;
  state.paused = false;
  state.answered = false;
  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.correct = 0;
  state.wrong = 0;
  state.playerHp = 60;
  state.enemiesDefeated = 0;
  state.turn = 0;
  state.remaining = 20;
  state.heavy = false;
  state.charges = { heavy: 2, heal: 1, insight: 1 };
  state.previousBest = kit.best();
  state.lastTs = performance.now();
  dom.pauseOverlay.hidden = true;
  setEnemy(0);
  showScreen('play');
  updateHud();
  nextQuestion();
  cancelAnimationFrame(state.raf);
  state.raf = requestAnimationFrame(loop);
}

function loop(ts) {
  if (!state.playing) return;
  const dt = state.lastTs ? Math.min(80, ts - state.lastTs) : 16;
  state.lastTs = ts;
  if (!state.paused && !state.answered) {
    state.remaining = Math.max(0, state.remaining - dt / 1000);
    updateHud();
    if (state.remaining <= 0) chooseAnswer(-1, { timeout: true });
  }
  state.raf = requestAnimationFrame(loop);
}

function endGame(win) {
  if (!state.playing) return;
  state.playing = false;
  cancelAnimationFrame(state.raf);
  if (win) state.score += 1000 + state.playerHp * 10;
  const newBest = state.score > state.previousBest && state.score > 0;
  kit.record({ score: state.score, correct: state.correct, wrong: state.wrong, maxCombo: state.maxCombo, won: win });
  if (win) kit.audio.victory(); else kit.audio.gameOver();
  $('over-score').textContent = formatScore(state.score);
  $('new-best').hidden = !newBest;
  $('over-enemies').textContent = String(state.enemiesDefeated);
  $('over-correct').textContent = String(state.correct);
  const total = state.correct + state.wrong;
  $('over-acc').textContent = total > 0 ? `${Math.round((state.correct / total) * 100)}%` : '0%';
  $('over-combo').textContent = String(state.maxCombo);
  $('over-title').textContent = win ? '决斗胜利' : '决斗失败';
  $('over-sub').textContent = win ? '三只怪兽都倒在了你的词汇量下。' : '怪兽还在决斗场里等你。';
  showScreen('over');
  updateIntro();
}

function togglePause() {
  if (!state.playing) return;
  state.paused = !state.paused;
  dom.pauseOverlay.hidden = !state.paused;
  if (!state.paused) state.lastTs = performance.now();
  updateAbilities();
}

$('btn-start').addEventListener('click', startGame);
$('btn-again').addEventListener('click', startGame);
$('btn-heavy').addEventListener('click', useHeavy);
$('btn-heal').addEventListener('click', useHeal);
$('btn-insight').addEventListener('click', useInsight);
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
  const key = event.key.toLowerCase();
  if (key >= '1' && key <= '4') {
    event.preventDefault();
    chooseAnswer(Number(key) - 1);
  } else if (key === 'q') {
    useHeavy();
  } else if (key === 'e') {
    useHeal();
  } else if (key === 'r') {
    useInsight();
  } else if (key === ' ') {
    event.preventDefault();
    togglePause();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.playing && !state.paused) togglePause();
});

updateIntro();
updateHp();
