// 設定頁：選擇翻譯目標語言（免費服務，不需 API key）
import { getSettings, saveSettings } from '../lib/storage.js';

const targetLangEl = document.getElementById('targetLang');
const statusEl = document.getElementById('status');

async function init() {
  const s = await getSettings();
  targetLangEl.value = s.targetLang || 'zh-TW';
}

document.getElementById('save').addEventListener('click', async () => {
  await saveSettings({ targetLang: targetLangEl.value });
  statusEl.classList.add('show');
  setTimeout(() => statusEl.classList.remove('show'), 1800);
});

init();
