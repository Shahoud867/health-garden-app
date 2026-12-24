/**
 * Text normalisation for the coach parser: one form for English, Urdu
 * script and Roman Urdu, so later rules match spelling variants.
 */

export type Lang = 'en' | 'ur' | 'roman_ur';

const URDU_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** Urdu script letters written with Arabic code points, mapped to Urdu. */
const URDU_LETTERS: Record<string, string> = {
  'ي': 'ی',
  'ى': 'ی',
  'ك': 'ک',
  'ه': 'ہ',
  'ة': 'ہ',
  'ۀ': 'ہ',
  'أ': 'ا',
  'إ': 'ا',
  'ٱ': 'ا',
};

/** Diacritics (zer, zabar, pesh, tashdeed …), tatweel and zero-width marks. */
const MARKS = /[\u064B-\u065F\u0670\u0640\u200B-\u200F\u2066-\u2069\uFEFF]/g;

export function hasUrduScript(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

/** Roman Urdu function words; two or more mark a message as Roman Urdu. */
const ROMAN_MARKERS = new Set([
  'mujhe',
  'mujhay',
  'mujh',
  'main',
  'mein',
  'mai',
  'me',
  'hai',
  'hain',
  'hy',
  'he',
  'nahi',
  'nai',
  'nahin',
  'na',
  'kya',
  'karun',
  'karoon',
  'kar',
  'karna',
  'kardo',
  'karo',
  'ho',
  'raha',
  'rahi',
  'gaya',
  'gayi',
  'ka',
  'ki',
  'ke',
  'ko',
  'se',
  'aur',
  'ab',
  'aaj',
  'kal',
  'ye',
  'yeh',
  'wo',
  'woh',
  'mera',
  'meri',
  'mere',
  'khana',
  'khaya',
  'khayi',
  'khai',
  'khaye',
  'piya',
  'pi',
  'pani',
  'paani',
  'dard',
  'wazan',
  'roz',
  'din',
  'hafte',
  'badal',
  'badlo',
  'do',
  'dun',
  'lun',
  'chahta',
  'chahti',
  'pasand',
  'sirf',
  'bhi',
  'kitni',
  'kitna',
  'kitne',
  'hun',
  'hoon',
  'tha',
  'thi',
  'ek',
  'aik',
  'teen',
  'char',
  'chaar',
  'theek',
  'thik',
  'acha',
  'achha',
  'kaise',
  'kyun',
  'liye',
  'wala',
  'wali',
  'rehta',
  'rehti',
  'hota',
  'hoti',
]);

/** Guesses the language of a message: Urdu script, Roman Urdu or English. */
export function detectLang(text: string): Lang {
  if (hasUrduScript(text)) return 'ur';
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const hits = words.filter((w) => ROMAN_MARKERS.has(w)).length;
  return hits >= 2 || (hits === 1 && words.length <= 3) ? 'roman_ur' : 'en';
}

/**
 * Lower-cased, one script per letter, digits as 0-9, apostrophes dropped
 * ("don't" → "dont"), other punctuation as spaces, single spaces.
 */
export function normalize(text: string): string {
  let s = text.normalize('NFKC').replace(MARKS, '');
  s = s.replace(/[۰-۹]/g, (d) => String(URDU_DIGITS.indexOf(d)));
  s = s.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
  s = s.replace(/[يىكهةۀأإٱ]/g, (c) => URDU_LETTERS[c] ?? c);
  s = s.toLowerCase();
  s = s.replace(/['’`]/g, '');
  // "1,800" → "1800" (thousands separators), before other punctuation goes.
  s = s.replace(/(\d)[,،](\d{3})(?!\d)/g, '$1$2');
  // Keep decimal points inside numbers ("68.5kg"); other punctuation → space.
  s = s.replace(/(\d)\.(\d)/g, '$1\uE000$2');
  s = s.replace(/[^\p{L}\p{N}\uE000\s]/gu, ' ').replace(/\uE000/g, '.');
  // "68kg" → "68 kg", "rs500" → "rs 500"
  s = s.replace(/(\d)([a-z\u0600-\u06FF])/g, '$1 $2').replace(/([a-z\u0600-\u06FF])(\d)/g, '$1 $2');
  return s.replace(/\s+/g, ' ').trim();
}

/** Collapses letters repeated 3+ times ("nooo" → "no", "paaani" → "paani"). */
export function squeeze(word: string): string {
  // Letters only: "1000" must stay 1000.
  return word.replace(/(\p{L})\1{2,}/gu, '$1$1');
}

export function words(normalized: string): string[] {
  return normalized.split(' ').filter(Boolean).map(squeeze);
}

/** Damerau-free edit distance, capped: used for typo-tolerant word matching. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(
        prev[j]! + 1,
        cur[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length]!;
}
