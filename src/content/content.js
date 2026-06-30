// 注入頁面的選取 overlay + 翻譯 tooltip（以 classic script 由 background 動態注入）
(() => {
  if (window.__ocrCardInjected) return;
  window.__ocrCardInjected = true;

  const PREFIX = 'ocrcard';
  let overlay = null;
  let rectEl = null;
  let startX = 0;
  let startY = 0;
  let dragging = false;

  // 收到啟動訊息 → 開始框選
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'ACTIVATE_OCR') startSelection();
  });

  function startSelection() {
    if (overlay) return; // 已在框選中
    overlay = document.createElement('div');
    overlay.className = `${PREFIX}-overlay`;

    rectEl = document.createElement('div');
    rectEl.className = `${PREFIX}-rect`;
    rectEl.style.display = 'none';
    overlay.appendChild(rectEl);

    const hint = document.createElement('div');
    hint.className = `${PREFIX}-hint`;
    hint.textContent = '拖曳框選英文單字 · 按 Esc 取消';
    overlay.appendChild(hint);

    document.documentElement.appendChild(overlay);

    overlay.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove, true);
    window.addEventListener('mouseup', onUp, true);
    window.addEventListener('keydown', onKey, true);
  }

  function teardownSelection() {
    if (!overlay) return;
    overlay.removeEventListener('mousedown', onDown);
    window.removeEventListener('mousemove', onMove, true);
    window.removeEventListener('mouseup', onUp, true);
    window.removeEventListener('keydown', onKey, true);
    overlay.remove();
    overlay = null;
    rectEl = null;
    dragging = false;
  }

  function onDown(e) {
    if (e.button !== 0) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    rectEl.style.display = 'block';
    updateRect(e.clientX, e.clientY);
    e.preventDefault();
  }

  function onMove(e) {
    if (!dragging) return;
    updateRect(e.clientX, e.clientY);
  }

  function onUp(e) {
    if (!dragging) return;
    dragging = false;
    const rect = computeRect(e.clientX, e.clientY);
    teardownSelection();
    if (rect.w < 4 || rect.h < 4) return; // 太小視為誤觸
    captureAndProcess(rect);
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      teardownSelection();
    }
  }

  function updateRect(curX, curY) {
    const r = computeRect(curX, curY);
    rectEl.style.left = r.x + 'px';
    rectEl.style.top = r.y + 'px';
    rectEl.style.width = r.w + 'px';
    rectEl.style.height = r.h + 'px';
  }

  function computeRect(curX, curY) {
    const x = Math.min(startX, curX);
    const y = Math.min(startY, curY);
    const w = Math.abs(curX - startX);
    const h = Math.abs(curY - startY);
    return { x, y, w, h };
  }

  async function captureAndProcess(rect) {
    const tip = showTooltip(rect);
    setLoading(tip, '辨識中…');
    try {
      const res = await chrome.runtime.sendMessage({
        type: 'OCR_REGION',
        rect,
        dpr: window.devicePixelRatio || 1
      });
      if (res?.ok) {
        renderResult(tip, res.record);
      } else {
        setError(tip, res?.error || '發生未知錯誤。');
      }
    } catch (e) {
      setError(tip, '與擴充功能背景溝通失敗，請重新整理頁面後再試。');
    }
  }

  // ---- Tooltip ----
  function showTooltip(rect) {
    const tip = document.createElement('div');
    tip.className = `${PREFIX}-tip`;

    // 定位在框選區左下方，避免超出視窗
    const top = Math.min(rect.y + rect.h + 8, window.innerHeight - 80);
    const left = Math.min(rect.x, window.innerWidth - 300);
    tip.style.top = Math.max(8, top) + 'px';
    tip.style.left = Math.max(8, left) + 'px';

    const close = document.createElement('button');
    close.className = `${PREFIX}-close`;
    close.textContent = '×';
    close.addEventListener('click', () => tip.remove());
    tip.appendChild(close);

    const body = document.createElement('div');
    body.className = `${PREFIX}-body`;
    tip.appendChild(body);
    tip._body = body;

    document.documentElement.appendChild(tip);
    return tip;
  }

  function setLoading(tip, text) {
    tip._body.innerHTML = '';
    const spinner = document.createElement('span');
    spinner.className = `${PREFIX}-spinner`;
    const label = document.createElement('span');
    label.textContent = ' ' + text;
    tip._body.appendChild(spinner);
    tip._body.appendChild(label);
  }

  function setError(tip, text) {
    tip._body.innerHTML = '';
    const el = document.createElement('div');
    el.className = `${PREFIX}-error`;
    el.textContent = text;
    tip._body.appendChild(el);
    autoClose(tip, 6000);
  }

  function renderResult(tip, record) {
    tip._body.innerHTML = '';
    const word = document.createElement('div');
    word.className = `${PREFIX}-word`;
    word.textContent = record.word;

    const trans = document.createElement('div');
    trans.className = `${PREFIX}-trans`;
    trans.textContent = (record.pos ? `(${record.pos}) ` : '') + (record.translation || '');

    const saved = document.createElement('div');
    saved.className = `${PREFIX}-saved`;
    saved.textContent = '✓ 已加入單字卡';

    tip._body.appendChild(word);
    tip._body.appendChild(trans);
    tip._body.appendChild(saved);
    autoClose(tip, 5000);
  }

  function autoClose(tip, ms) {
    setTimeout(() => tip.remove(), ms);
  }
})();
