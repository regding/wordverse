import { createProgress } from './shared/progress.js';
import { createPrefs } from './shared/prefs.js';
import { createAudio } from './shared/audio.js';
import { createStore } from './shared/storage.js';
import { WORDS } from './shared/words.js';

function getStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

const storage = getStorage();
const progress = createProgress(storage);
const prefs = createPrefs(storage);
const audio = createAudio(prefs.get().muted);
const mistakes = createStore(storage);

const $ = (id) => document.getElementById(id);
const cards = [...document.querySelectorAll('.game-card')];
const filters = [...document.querySelectorAll('.filter')];

function renderStats() {
  const value = progress.get();
  const total = value.correct + value.wrong;
  $('stat-games').textContent = String(value.games);
  $('stat-correct').textContent = value.correct.toLocaleString('en-US');
  $('stat-accuracy').textContent = total > 0 ? `${Math.round((value.correct / total) * 100)}%` : '—';
  $('stat-mistakes').textContent = String(mistakes.getMistakeCount());

  for (const el of document.querySelectorAll('[data-best]')) {
    const best = progress.getBest(el.dataset.best);
    el.textContent = best > 0 ? best.toLocaleString('en-US') : '0';
  }
}

function renderDaily() {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const day = Math.floor((now - start) / 86400000);
  const word = WORDS[day % WORDS.length];
  $('daily-word').textContent = word.en;
  $('daily-zh').textContent = word.zh;
  $('daily-speak').addEventListener('click', () => {
    audio.unlock();
    if (!('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance(word.en);
    utterance.lang = 'en-US';
    utterance.rate = 0.88;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  });
}

function applyFilter(filter) {
  let visible = 0;
  for (const card of cards) {
    const show = filter === 'all' || card.dataset.category === filter;
    card.hidden = !show;
    if (show) visible += 1;
  }
  $('empty-filter').hidden = visible > 0;
  for (const button of filters) button.classList.toggle('active', button.dataset.filter === filter);
}

function mountSound() {
  const button = $('btn-sound');
  const paint = () => {
    const muted = audio.isMuted();
    button.textContent = muted ? '🔇' : '🔊';
    button.setAttribute('aria-label', muted ? '开启音效' : '静音');
  };
  button.addEventListener('click', () => {
    audio.unlock();
    const muted = audio.toggle();
    prefs.setMuted(muted);
    paint();
    if (!muted) audio.click();
  });
  paint();
}

for (const button of filters) {
  button.addEventListener('click', () => applyFilter(button.dataset.filter));
}

$('btn-random').addEventListener('click', () => {
  audio.unlock();
  audio.click();
  const visible = cards.filter((card) => !card.hidden);
  const card = visible[Math.floor(Math.random() * visible.length)];
  if (card) window.location.href = card.href;
});

renderStats();
renderDaily();
mountSound();
applyFilter('all');
