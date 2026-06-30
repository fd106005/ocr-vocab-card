# OCR 單字卡 Chrome Extension

在任意網頁上用快捷鍵或右鍵啟動 OCR，拖曳框選英文單字，辨識後立即顯示中文翻譯，
並補上詞性與例句，自動收藏成單字卡。**完全免費、不需要任何 API key。**

## 功能
- **框選 OCR**：快捷鍵 `Ctrl+Shift+S`（Mac：`Cmd+Shift+S`）或右鍵選單「OCR 框選單字」啟動，拖曳矩形框選單字。
- **即時翻譯**：辨識後在選取處旁彈出浮動小卡，顯示單字與中文翻譯。
- **單字加值**：取得中文翻譯、詞性、英文例句與例句翻譯。
- **單字卡列表**：卡片版面管理所有單字，可搜尋、置頂、刪除，資料存於瀏覽器本機。

## 技術架構
- **Manifest V3**，純前端，無需後端伺服器，**不需付費或註冊**。
- OCR 使用本地 [Tesseract.js](https://tesseract.projectnaptha.com/)（`vendor/` 內已內含，離線可用）。
- 截圖裁切與 OCR 在 **offscreen document** 執行（MV3 service worker 無法直接跑 wasm/canvas）。
- 加值資料來自免費服務：
  - [Free Dictionary API](https://dictionaryapi.dev/)：詞性與英文例句。
  - [MyMemory](https://mymemory.translated.net/)：免費翻譯（單字與例句翻成中文）。

```
content script（框選矩形）
  → background（captureVisibleTab 截圖 + 協調）
    → offscreen document（裁切 + Tesseract OCR）
  → background 呼叫免費字典 / 翻譯 API（翻譯/詞性/例句）
    → 回 content 顯示 tooltip + 存入 chrome.storage.local
```

## 安裝（開發者模式載入）
1. 開啟 `chrome://extensions`，右上角開啟「開發者模式」。
2. 點「載入未封裝項目」，選擇本專案資料夾（含 `manifest.json` 的那層）。
3. 確認沒有錯誤後，工具列會出現本擴充圖示。**安裝完即可直接使用，無需設定。**

## 使用
1. 在任一含英文的網頁，按 `Ctrl+Shift+S` 或右鍵選「OCR 框選單字」。
2. 拖曳一個矩形框住要查的英文單字後放開。
3. 浮動小卡顯示單字與翻譯，並自動加入單字卡。
4. 點面板的「📚 開啟單字列表」查看 / 管理所有單字卡。

## 設定（可選）
點工具列圖示 →「⚙️ 設定」，可切換翻譯語言（繁體 / 簡體中文）。設定存於本機。

## 注意事項
- `chrome://`、Chrome 線上應用程式商店等特殊頁面無法注入，無法在這些頁面使用。
- 框選 OCR 以「畫面像素」為準，請確保要辨識的文字清楚、夠大，辨識率較佳。
- 免費翻譯服務（MyMemory）有每日用量上限；個人使用通常足夠，若達上限會顯示提示，隔日恢復。
- 查不到的冷僻字可能沒有詞性 / 例句，此時仍會顯示翻譯。

## 檔案結構
```
manifest.json
src/
  background.js          service worker：選單/快捷鍵、截圖、協調、加值
  content/               框選 overlay + 翻譯 tooltip
  offscreen/             裁切截圖 + Tesseract OCR
  popup/                 工具列面板（兩個按鈕）
  wordlist/              單字卡列表頁
  options/               設定頁（翻譯語言）
  lib/storage.js         chrome.storage 封裝（CRUD、置頂排序）
  lib/enrich.js          免費字典 + 翻譯 API 呼叫
vendor/                  Tesseract.js 與英文語言資料（離線）
icons/                   擴充圖示
```

## 更新 Tesseract 資產
`vendor/` 內的檔案取自 npm 套件 `tesseract.js@5` 與 `tesseract.js-core@5`，
語言檔取自 <https://tessdata.projectnaptha.com/4.0.0/eng.traineddata.gz>。
若要更新，重新下載對應檔案覆蓋即可。
