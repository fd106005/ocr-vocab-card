// 單字列表（卡片版面）
import { getWords, deleteWord, togglePin } from '../lib/storage.js';

const grid = document.getElementById('grid');
const emptyEl = document.getElementById('empty');
const countEl = document.getElementById('count');
const searchEl = document.getElementById('search');

let allWords = [];

document.getElementById('settings-btn').addEventListener('click', () => {
  if (chrome.runtime.openOptionsPage) chrome.runtime.openOptionsPage();
  else chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html') });
});

searchEl.addEventListener('input', render);

// storage 變動 → 即時同步
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.words) load();
});

async function load() {
  allWords = await getWords();
  render();
}

function render() {
  const q = searchEl.value.trim().toLowerCase();
  const words = q
    ? allWords.filter(
        (w) =>
          w.word.toLowerCase().includes(q) ||
          (w.translation || '').toLowerCase().includes(q)
      )
    : allWords;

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
