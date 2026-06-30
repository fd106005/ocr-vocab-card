// popup 面板：兩個按鈕
document.getElementById('open-list').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('src/wordlist/wordlist.html') });
  window.close();
});

document.getElementById('open-settings').addEventListener('click', () => {
  // 開啟設定頁（options）
  if (chrome.runtime.openOptionsPage) {
    chrome.runtime.openOptionsPage();
  } else {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html') });
  }
  window.close();
});
