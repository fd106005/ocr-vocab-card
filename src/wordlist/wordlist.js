// 單字列表（卡片版面）
import { getWords, deleteWord, togglePin, getSettings, saveSettings } from '../lib/storage.js';

const grid = document.getElementById('grid');
const emptyEl = document.getElementById('empty');
const countEl = document.getElementById('count');
const searchEl = document.getElementById('search');
const sortEl = document.getElementById('sort');

let allWords = [];
let sortMode = 'date'; // date / alpha / random
const randomKeys = new Map(); // id → 隨機鍵（讓「隨機」排序在重繪間保持穩定）

document.getElementById('settings-btn').addEventListener('click', () => {
  if (chrome.runtime.openOptionsPage) chrome.runtime.openOptionsPage();
  else chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html') });
});

searchEl.addEventListener('input', render);

sortEl.addEventListener('change', () => {
  sortMode = sortEl.value;
  if (sortMode === 'random') reshuffle(); // 每次選「隨機」重新洗牌
  saveSettings({ sortMode }); // 記住偏好
  render();
});

// storage 變動 → 即時同步
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.words) load();
});

async function load() {
  const settings = await getSettings();
  sortMode = settings.sortMode || 'date';
  sortEl.value = sortMode;
  allWords = await getWords();
  render();
}

function render() {
  const q = searchEl.value.trim().toLowerCase();
  const filtered = q
    ? allWords.filter(
        (w) =>
          w.word.toLowerCase().includes(q) ||
          (w.translation || '').toLowerCase().includes(q)
      )
    : allWords;
  const words = applySort(filtered);

  countEl.textContent = allWords.length ? `共 ${allWords.length} 個單字` : '';
  grid.innerHTML = '';

  if (words.length === 0) {
    emptyEl.hidden = allWords.length !== 0; // 有資料但搜尋無結果時不顯示空狀態文案
    if (allWords.length !== 0) {
      const none = document.createElement('p');
      none.style.color = '#6b7280';
      none.textContent = '找不到符合的單字。';
      grid.appendChild(none);
    }
    return;
  }
  emptyEl.hidden = true;

  for (const w of words) grid.appendChild(buildCard(w));
}

// 套用排序：置頂卡片永遠在前（維持原置頂順序），其餘依所選方式排序
function applySort(list) {
  const pinned = list.filter((w) => w.pinned);
  const rest = list.filter((w) => !w.pinned);

  if (sortMode === 'alpha') {
    rest.sort((a, b) =>
      a.word.toLowerCase().localeCompare(b.word.toLowerCase(), 'en')
    );
  } else if (sortMode === 'random') {
    rest.sort((a, b) => randKey(a.id) - randKey(b.id));
  } else {
    // date：新到舊
    rest.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  return [...pinned, ...rest];
}

function randKey(id) {
  if (!randomKeys.has(id)) randomKeys.set(id, Math.random());
  return randomKeys.get(id);
}

function reshuffle() {
  randomKeys.clear();
}

function buildCard(w) {
  const card = el('div', 'card' + (w.pinned ? ' pinned' : ''));

  if (w.pinned) card.appendChild(el('span', 'pin-flag', '📌 置頂'));

  // 按鈕
  const btns = el('div', 'card-btns');
  const pinBtn = el('button', 'pin' + (w.pinned ? ' active' : ''), '📌');
  pinBtn.title = w.pinned ? '取消置頂' : '置頂';
  pinBtn.addEventListener('click', async () => {
    await togglePin(w.id);
    load();
  });
  const delBtn = el('button', 'del', '🗑');
  delBtn.title = '刪除';
  delBtn.addEventListener('click', async () => {
    if (confirm(`確定刪除「${w.word}」？`)) {
      await deleteWord(w.id);
      load();
    }
  });
  btns.appendChild(pinBtn);
  btns.appendChild(delBtn);
  card.appendChild(btns);

  // 標題
  const head = el('div', 'card-head');
  head.appendChild(el('span', 'word', w.word));
  if (w.pos) head.appendChild(el('span', 'pos', w.pos));
  card.appendChild(head);

  if (w.translation) card.appendChild(el('div', 'translation', w.translation));

  // 例句
  if (w.example_en || w.example_zh) {
    const ex = el('div', 'example');
    if (w.example_en) ex.appendChild(el('div', 'ex-en', w.example_en));
    if (w.example_zh) ex.appendChild(el('div', 'ex-zh', w.example_zh));
    card.appendChild(ex);
  }

  return card;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

load();
