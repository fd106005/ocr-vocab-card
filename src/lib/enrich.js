// 免費單字加值：Free Dictionary API（詞性 + 英文例句）+ MyMemory（免費翻譯，無需 key）

const DICT_URL = 'https://api.dictionaryapi.dev/api/v2/entries/en/';
const GOOGLE_URL = 'https://translate.googleapis.com/translate_a/single';
const TRANSLATE_URL = 'https://api.mymemory.translated.net/get';

// 英文詞性 → 繁體中文
const POS_MAP = {
  noun: '名詞',
  verb: '動詞',
  adjective: '形容詞',
  adverb: '副詞',
  pronoun: '代名詞',
  preposition: '介系詞',
  conjunction: '連接詞',
  interjection: '感嘆詞',
  exclamation: '感嘆詞',
  determiner: '限定詞',
  article: '冠詞',
  numeral: '數詞',
  abbreviation: '縮寫',
  phrase: '片語'
};

/**
 * 取得單字加值資訊（免費、不需 key）
 * @param {string} word
 * @param {{targetLang?:string}} settings
 * @returns {Promise<{translation:string, pos:string, example_en:string, example_zh:string}>}
 */
export async function enrichWord(word, settings) {
  const target = (settings && settings.targetLang) || 'zh-TW';

  // 翻譯（必要）與字典（可選）並行
  const [dict, translation] = await Promise.all([
    fetchDictionary(word).catch(() => ({ pos: '', example_en: '' })),
    translate(word, target) // 失敗會丟 EnrichError
  ]);

  // 有英文例句時，順便翻成中文（失敗就留空，不影響主流程）
  let example_zh = '';
  if (dict.example_en) {
    example_zh = await translate(dict.example_en, target).catch(() => '');
  }

  return {
    translation: translation || '',
    pos: dict.pos || '',
    example_en: dict.example_en || '',
    example_zh
  };
}

/** 查 Free Dictionary API → { pos, example_en } */
async function fetchDictionary(word) {
  const res = await fetch(DICT_URL + encodeURIComponent(word.toLowerCase()));
  if (!res.ok) return { pos: '', example_en: '' }; // 404 = 查無此字
  const data = await res.json();
  const entry = Array.isArray(data) ? data[0] : null;
  const meanings = entry?.meanings || [];

  let pos = '';
  let example_en = '';
  // 取第一個詞性；並找第一個帶例句的定義
  for (const m of meanings) {
    if (!pos && m.partOfSpeech) {
      pos = POS_MAP[m.partOfSpeech] || m.partOfSpeech;
    }
    const def = (m.definitions || []).find((d) => d.example);
    if (def) {
      example_en = def.example;
      pos = POS_MAP[m.partOfSpeech] || m.partOfSpeech || pos;
      break;
    }
  }
  return { pos, example_en };
}

/**
 * 翻譯 text（en → target）
 * 優先用 Google 免費翻譯端點（單字品質佳），失敗再退回 MyMemory。
 */
async function translate(text, target) {
  try {
    return await googleTranslate(text, target);
  } catch (_) {
    return await myMemoryTranslate(text, target); // 失敗會丟 EnrichError
  }
}

/** Google 免費翻譯端點（translate_a/single），品質佳、不需 key */
async function googleTranslate(text, target) {
  const params = new URLSearchParams({
    client: 'gtx',
    sl: 'en',
    tl: target,
    dt: 't',
    q: text
  });
  const res = await fetch(`${GOOGLE_URL}?${params.toString()}`);
  if (!res.ok) throw new EnrichError('TRANSLATE', `翻譯服務回應錯誤（${res.status}）。`);
  const data = await res.json();
  // 回傳格式：[[["商店","Shop",...], ...], ...]
  const segs = Array.isArray(data?.[0]) ? data[0] : [];
  const out = segs.map((s) => (s && s[0]) || '').join('').trim();
  if (!out) throw new EnrichError('TRANSLATE', '翻譯結果為空。');
  return out;
}

/** MyMemory 免費翻譯（備援） */
async function myMemoryTranslate(text, target) {
  const params = new URLSearchParams({ q: text, langpair: `en|${target}` });
  let res;
  try {
    res = await fetch(`${TRANSLATE_URL}?${params.toString()}`);
  } catch (_) {
    throw new EnrichError('NETWORK', '無法連線到翻譯服務，請檢查網路。');
  }
  if (!res.ok) {
    throw new EnrichError('TRANSLATE', `翻譯服務回應錯誤（${res.status}）。`);
  }
  const data = await res.json();
  if (data.responseStatus && Number(data.responseStatus) !== 200) {
    const msg = data.responseDetails || '翻譯服務暫時無法使用。';
    throw new EnrichError('TRANSLATE', `翻譯失敗：${msg}`);
  }
  return (data.responseData?.translatedText || '').trim();
}

export class EnrichError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'EnrichError';
    this.code = code;
  }
}
