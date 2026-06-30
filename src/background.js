// Service worker：右鍵選單 / 快捷鍵 → 截圖 → offscreen OCR → 免費字典/翻譯加值 → 存檔
import { addWord, getSettings } from './lib/storage.js';
import { enrichWord } from './lib/enrich.js';

const MENU_ID = 'ocr-select-word';

// ---- 安裝：建立右鍵選單 ----
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: 'OCR 框選單字',
    contexts: ['page', 'selection', 'image', 'link', 'video']
  });
});

// ---- 觸發來源：右鍵選單 ----
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID && tab?.id) activate(tab);
});

// ---- 觸發來源：快捷鍵 ----
chrome.commands.onCommand.addListener((command) => {
  if (command !== 'activate-ocr') return;
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (tab?.id) activate(tab);
  });
});

/** 注入 content script 並啟動框選 overlay */
async function activate(tab) {
  if (!isInjectable(tab.url)) {
    console.warn('[OCR] 此頁面無法注入：', tab.url);
    return;
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['src/content/content.js']
    });
    await chrome.scripting.insertCSS({
      target: { tabId: tab.id },
      files: ['src/content/content.css']
    });
    await chrome.tabs.sendMessage(tab.id, { type: 'ACTIVATE_OCR' });
  } catch (e) {
    console.error('[OCR] 啟動失敗：', e);
  }
}

function isInjectable(url = '') {
  return /^(https?|file|ftp):/.test(url) &&
    !url.startsWith('https://chrome.google.com/webstore') &&
    !url.startsWith('https://chromewebstore.google.com');
}

// ---- 接收 content script 傳來的框選區域 ----
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'OCR_REGION') {
    handleRegion(msg, sender)
      .then(sendResponse)
      .catch((e) => sendResponse({ ok: false, code: e.code || 'ERROR', error: e.message }));
    return true; // 非同步回應
  }
});

async function handleRegion(msg, sender) {
  const tab = sender.tab;
  // 1. 截取目前可見分頁
  const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });

  // 2. 交給 offscreen 裁切 + OCR
  await ensureOffscreen();
  const ocr = await chrome.runtime.sendMessage({
    target: 'offscreen',
    type: 'OCR_CROP',
    dataUrl,
    rect: msg.rect,
    dpr: msg.dpr
  });
  if (!ocr?.ok) {
    return { ok: false, code: 'OCR_FAIL', error: ocr?.error || 'OCR 失敗，請再試一次。' };
  }

  // 3. 清理成單一英文單字
  const word = cleanWord(ocr.text);
  if (!word) {
    return { ok: false, code: 'NO_TEXT', error: '沒有辨識到英文單字，請框選清楚一點再試。' };
  }

  // 4. 免費字典 + 翻譯加值
  const settings = await getSettings();
  const info = await enrichWord(word, settings); // EnrichError 會往外丟並被攔截

  // 5. 存檔
  const record = await addWord({ word, ...info });
  return { ok: true, record };
}

/** 從 OCR 文字抽出最可能的英文單字（取最長的字母序列） */
function cleanWord(text) {
  const tokens = (text || '').match(/[A-Za-z]+(?:[-'][A-Za-z]+)*/g);
  if (!tokens || tokens.length === 0) return '';
  tokens.sort((a, b) => b.length - a.length);
  return tokens[0];
}

// ---- offscreen document 管理 ----
let creatingOffscreen = null;
async function ensureOffscreen() {
  const has = await chrome.offscreen.hasDocument();
  if (has) return;
  if (creatingOffscreen) {
    await creatingOffscreen;
    return;
  }
  creatingOffscreen = chrome.offscreen.createDocument({
    url: 'src/offscreen/offscreen.html',
    reasons: ['DOM_SCRAPING'],
    justification: '裁切截圖並用 Tesseract.js 進行 OCR 文字辨識'
  });
  try {
    await creatingOffscreen;
  } finally {
    creatingOffscreen = null;
  }
}
