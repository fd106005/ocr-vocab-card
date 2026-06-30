// chrome.storage.local 讀寫封裝
// 單字物件結構：
//   { id, word, translation, pos, example_en, example_zh, pinned, createdAt }

const WORDS_KEY = 'words';
const SETTINGS_KEY = 'settings';

const DEFAULT_SETTINGS = {
  targetLang: 'zh-TW', // 翻譯目標語言：zh-TW（繁中）/ zh-CN（簡中）
  sortMode: 'date' // 單字列表排序：date（建立日期）/ alpha（字母）/ random（隨機）
};

/** 取得所有單字（已排序：置頂優先，其次時間新到舊） */
export async function getWords() {
  const data = await chrome.storage.local.get(WORDS_KEY);
  const words = data[WORDS_KEY] || [];
  return sortWords(words);
}

/** 新增單字；若同字已存在則更新內容（保留 id / pinned / 原建立時間） */
export async function addWord(entry) {
  const data = await chrome.storage.local.get(WORDS_KEY);
  const words = data[WORDS_KEY] || [];

  const key = (entry.word || '').trim().toLowerCase();
  const existing = words.find((w) => w.word.trim().toLowerCase() === key);

  if (existing) {
    Object.assign(existing, {
      translation: entry.translation ?? existing.translation,
      pos: entry.pos ?? existing.pos,
      example_en: entry.example_en ?? existing.example_en,
      example_zh: entry.example_zh ?? existing.example_zh,
      updatedAt: Date.now()
    });
    await chrome.storage.local.set({ [WORDS_KEY]: words });
    return existing;
  }

  const record = {
    id: crypto.randomUUID(),
    word: entry.word,
    translation: entry.translation || '',
    pos: entry.pos || '',
    example_en: entry.example_en || '',
    example_zh: entry.example_zh || '',
    pinned: false,
    createdAt: Date.now()
  };
  words.push(record);
  await chrome.storage.local.set({ [WORDS_KEY]: words });
  return record;
}

/** 刪除單字 */
export async function deleteWord(id) {
  const data = await chrome.storage.local.get(WORDS_KEY);
  const words = (data[WORDS_KEY] || []).filter((w) => w.id !== id);
  await chrome.storage.local.set({ [WORDS_KEY]: words });
}

/** 切換置頂狀態 */
export async function togglePin(id) {
  const data = await chrome.storage.local.get(WORDS_KEY);
  const words = data[WORDS_KEY] || [];
  const w = words.find((x) => x.id === id);
  if (w) {
    w.pinned = !w.pinned;
    if (w.pinned) w.pinnedAt = Date.now();
    await chrome.storage.local.set({ [WORDS_KEY]: words });
  }
}

/** 排序：置頂優先（最近置頂在前），其餘時間新到舊 */
export function sortWords(words) {
  return [...words].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.pinned && b.pinned) return (b.pinnedAt || 0) - (a.pinnedAt || 0);
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

/** 讀取設定（翻譯語言等） */
export async function getSettings() {
  const data = await chrome.storage.local.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...(data[SETTINGS_KEY] || {}) };
}

/** 儲存設定 */
export async function saveSettings(settings) {
  const merged = { ...(await getSettings()), ...settings };
  await chrome.storage.local.set({ [SETTINGS_KEY]: merged });
  return merged;
}

export { WORDS_KEY, SETTINGS_KEY };
