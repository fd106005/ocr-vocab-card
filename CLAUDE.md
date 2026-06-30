# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A Manifest V3 Chrome extension. The user drags a rectangle over English text on any web page; the
region is OCR'd locally, enriched with a translation / part-of-speech / example sentence from **free,
keyless** web APIs, and saved as a vocabulary card. **There is no build step, no bundler, no tests, and
no package.json** — the source files are loaded directly as the extension. UI text and comments are in
Traditional Chinese.

## Develop / run

Load unpacked, then reload after edits:
1. `chrome://extensions` → enable Developer mode → "Load unpacked" → select this folder.
2. After changing any source file, click the **reload (🔄)** icon on the extension card. Editing
   `background.js` or the manifest *requires* a reload; content-script changes also need a reload **and**
   a refresh of the target tab (content scripts are injected dynamically, not declared in the manifest).
3. Debugging: the service worker and the offscreen document each have their own DevTools console
   (open via the links on the `chrome://extensions` card). OCR/translation logs surface there, not in
   the page console.

## Architecture (the request flow is the key thing to understand)

A single OCR action hops across **four** extension contexts. Tracing one selection:

1. **content script** ([src/content/content.js](src/content/content.js)) — injected on demand by the
   background worker (not via manifest `content_scripts`). Draws the selection overlay, captures the
   rectangle in **viewport CSS pixels** plus `devicePixelRatio`, and sends `OCR_REGION` to the
   background. Also renders the result tooltip.
2. **background service worker** ([src/background.js](src/background.js)) — the orchestrator. Triggered
   by the context menu or the `activate-ocr` command. On `OCR_REGION`: `captureVisibleTab` → ensure the
   offscreen document exists → forward the screenshot to it → take the OCR text → `cleanWord()` (extract
   the longest alphabetic token) → `enrichWord()` → `addWord()` → reply to the content script.
3. **offscreen document** ([src/offscreen/](src/offscreen/)) — exists because an MV3 service worker
   cannot run canvas/WASM. It crops the screenshot (`rect * devicePixelRatio`, upscaled 2× for small
   text) and runs Tesseract.js. One reused worker instance.
4. **enrich** ([src/lib/enrich.js](src/lib/enrich.js)) — called from the background worker. Runs in the
   worker context, not offscreen.

Pages that read storage directly (no message passing): **popup**
([src/popup/](src/popup/)), **wordlist** ([src/wordlist/](src/wordlist/), the card grid), and
**options** ([src/options/](src/options/), translation-language setting only).

### Message routing convention
`chrome.runtime.sendMessage` is a broadcast. Background↔offscreen messages carry `target: 'offscreen'`
and the offscreen listener ignores anything else; the background listener keys off distinct `type`
values (`OCR_REGION` vs `OCR_CROP`). Keep this discriminator when adding messages or contexts will
swallow each other's traffic.

### Enrichment is free and keyless
[src/lib/enrich.js](src/lib/enrich.js) gets POS + an English example from the Free Dictionary API, and
translates the word and that example via **Google's `translate_a/single` endpoint (primary), MyMemory
(fallback)** — the earlier Anthropic/Claude design was dropped because it required a paid key. Dictionary
failures degrade silently (card still saves with just a translation); only a total translation failure
throws `EnrichError`, whose `.code`/`.message` flow back to the tooltip. Any new enrichment host must be
added to `host_permissions` in [manifest.json](manifest.json).

### Storage shape
[src/lib/storage.js](src/lib/storage.js) is the only module touching `chrome.storage.local`. Words are
deduped by lowercased `word` (re-adding updates in place). Sort order is pinned-first
(most-recently-pinned first), then newest `createdAt`. The wordlist page re-renders live via
`chrome.storage.onChanged`.

## Gotchas that will silently break OCR if changed

- **CSP**: `manifest.json` sets `content_security_policy.extension_pages` to include
  `'wasm-unsafe-eval'`. Without it, MV3 blocks Tesseract's `WebAssembly.instantiate`.
- **`workerBlobURL: false`** in [src/offscreen/offscreen.js](src/offscreen/offscreen.js): MV3 CSP blocks
  blob: workers, so Tesseract must load its worker from the extension URL.
- **devicePixelRatio**: the rectangle is CSS px but the screenshot is device px. Crop math multiplies by
  `dpr`; dropping it misaligns the crop on HiDPI displays.
- **`vendor/`** holds the offline Tesseract.js v5 bundle (core JS + all four wasm variants:
  plain/simd/lstm/simd-lstm + `eng.traineddata.gz`). All four core variants are committed because
  Tesseract auto-selects one at runtime based on SIMD support and OEM. These are committed to the repo on
  purpose (clone-and-run, no CDN). Paths are resolved with `chrome.runtime.getURL` and must stay listed
  in `web_accessible_resources`.

## Notes

- `default_locale` must NOT be set unless a `_locales/` dir exists, or Chrome rejects the load.
- Special pages (`chrome://`, the Web Store) cannot be injected; `isInjectable()` in the background
  worker guards this.
