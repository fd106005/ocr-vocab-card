// 在 offscreen 文件內：裁切截圖 + Tesseract.js OCR
// 透過 vendor/tesseract.min.js 提供的全域 Tesseract 物件

const UPSCALE = 2; // 放大裁切圖以提升小字辨識率

let workerPromise = null;

function getWorker() {
  if (!workerPromise) {
    workerPromise = Tesseract.createWorker('eng', 1, {
      workerPath: chrome.runtime.getURL('vendor/worker.min.js'),
      corePath: chrome.runtime.getURL('vendor/'),
      langPath: chrome.runtime.getURL('vendor/'),
      // MV3 CSP 下不能用 blob: worker，直接從擴充 URL 載入
      workerBlobURL: false,
      gzip: true
    });
  }
  return workerPromise;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.target !== 'offscreen' || msg.type !== 'OCR_CROP') return;
  processCrop(msg)
    .then((text) => sendResponse({ ok: true, text }))
    .catch((e) => sendResponse({ ok: false, error: e?.message || String(e) }));
  return true; // 非同步
});

async function processCrop({ dataUrl, rect, dpr }) {
  const canvas = await cropImage(dataUrl, rect, dpr || 1);
  const worker = await getWorker();
  const { data } = await worker.recognize(canvas);
  return (data?.text || '').trim();
}

function cropImage(dataUrl, rect, dpr) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const sx = Math.max(0, Math.round(rect.x * dpr));
      const sy = Math.max(0, Math.round(rect.y * dpr));
      const sw = Math.max(1, Math.round(rect.w * dpr));
      const sh = Math.max(1, Math.round(rect.h * dpr));

      const canvas = document.createElement('canvas');
      canvas.width = sw * UPSCALE;
      canvas.height = sh * UPSCALE;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      // 白底，避免半透明區域影響辨識
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      resolve(canvas);
    };
    img.onerror = () => reject(new Error('截圖載入失敗'));
    img.src = dataUrl;
  });
}
