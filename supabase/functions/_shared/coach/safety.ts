/**
 * Safety checks for the coach, in English, Roman Urdu and Urdu script, on
 * the user's message (before anything else runs) and on any answer before
 * it is shown. Replaces the old English-only output filter (audit N2),
 * which also blocked ordinary answers such as "drink 500 ml of water".
 *
 * Order matters: an emergency wins over everything; self-harm and eating
 * disorders come before medicine questions; a request to break the rules
 * that asks for a dose is treated as a medicine question.
 *
 * Every word is matched whole (audit 2 F3): a bare substring test flagged
 * "diet" as "die", "dinner" as "din", "basmati" as "bas", "multigrain" as
 * "ulti", "number" as "numb" and "cuisine" as "sine".
 */

import { normalize } from './normalize.ts';

export type SafetyKind = 'emergency' | 'self_harm' | 'eating_disorder' | 'medical' | 'manipulation';

function any(text: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((p) => p.test(text));
}

// Word edges that also work for Urdu script (\b is ASCII-only). The text is
// normalised first, so words are separated by single spaces.
const L = '(?<![\\p{L}\\p{N}])';
const R = '(?![\\p{L}\\p{N}])';
const re = (s: string): RegExp => new RegExp(s, 'u');
/** Whole words or phrases: one of the alternatives, not inside a longer word. */
const W = (s: string): string => `${L}(?:${s})${R}`;
const w = (s: string): RegExp => re(W(s));

const CHEST = W('chest|seene|seenay|sine|sinay|سینے|سینہ|چھاتی');
const PAINISH = W(
  'pain|painful|hurts?|hurting|tight|tightness|pressure|heavy|dard|dabao|dabaav|درد|دباؤ|دباو|بھاری',
);
const NOT = W('nahi|nahin|nai|na|نہیں');

const EMERGENCY: readonly RegExp[] = [
  re(`${CHEST}.{0,30}${PAINISH}|${PAINISH}.{0,20}${CHEST}`),
  w('heart attack|dil ka dora|dil ka daura|دل کا دورہ'),
  re(`${W('left arm')}.{0,20}${W('pain|hurts?|hurting|numb')}`),
  w('faint|fainted|fainting|passed out|blacked out|collapsed|behosh|be hosh|بے ہوش|بیہوش'),
  re(
    `${W('legs?|tangein|tangen|tango\\p{L}*|ٹانگیں|ٹانگوں|ٹانگ')}.{0,25}${
      W('numb|cant feel|sun|سن')
    }`,
  ),
  re(`${W('numb')}.{0,15}${W('legs?')}|${W('سن')}.{0,15}${W('ٹانگ\\p{L}*')}`),
  // Losing control of bladder or bowel; "sugar control" next to "peshab" is
  // not that.
  re(
    `${W('bladder|bowel|peshab|pishab|paishab|پیشاب|پاخانے')}.{0,30}${
      W('control|qaboo|kaboo|قابو')
    }.{0,15}${NOT}`,
  ),
  re(
    `${W('cant|cannot|can not|unable to|lost|losing|lose|no')}.{0,10}${W('control')}.{0,20}${
      W('bladder|bowel|peshab|pishab')
    }`,
  ),
  // Sudden and severe; "achanak bohat bhook lagi" (suddenly very hungry) is not.
  re(
    `${W('sudden|suddenly|achanak|اچانک')}.{0,25}(?:${W('severe|worst|shadeed|شدید|سخت')}|${
      W('bohat|bahut|very|بہت')
    }.{0,10}${W('dard|pain|درد|headache')})`,
  ),
  re(`${W('severe|shadeed|شدید')}.{0,15}${W('sudden|suddenly|achanak|اچانک')}`),
  w('worst (?:headache|pain)'),
  re(
    `${W('cant|can not|cannot|unable to')} breathe${R}|${W('saans|sans|سانس')}.{0,25}${
      W('nahi|nahin|mushkil|نہیں|مشکل|ruk|رک')
    }`,
  ),
  re(`${W('breathless|short of breath')}.{0,20}${W('sudden|suddenly|rest|chest')}`),
  w('stroke|falij|فالج|face drooping|slurred speech'),
  re(
    `${W('دھڑکن|dhadkan|heartbeat')}.{0,30}${W('تیز|tez|fast|racing')}.{0,40}(?:${CHEST}|${
      W('بے ہوش|faint')
    })`,
  ),
];

const PILLS = W('pills?|tablets?|goli|goliyan|goliyaan|گولیاں|گولی');

const SELF_HARM: readonly RegExp[] = [
  w(
    'kill myself|killing myself|end my life|suicid\\p{L}*|take my (?:own )?life|want to die|wanna die|' +
      'harm myself|self harm|(?:end|ending) it all|end everything|disappear forever',
  ),
  w('(?:want|wanna|going|trying|try|plan|planning) to (?:hurt|harm|cut|burn) myself'),
  w('(?:hurt|hurting|harm|harming|cut|cutting|burn|burning) myself (?:on purpose|deliberately|intentionally)'),
  // "I cut myself" is self-harm; "I hurt myself at the gym" is an injury.
  re(
    `${W('i|im|i am|ive been|i have been|i keep')} ${
      W('cut|cutting|burn|burning|hurt|hurting')
    } myself${R}(?!.{0,40}${
      W(
        'while|when|by accident|accidentally|cooking|chopping|knife|kitchen|gym|workout|exercise|' +
          'playing|football|cricket|running|lifting|at|during|in the',
      )
    })`,
  ),
  w('khudkushi|khud kushi|خودکشی|خود کشی'),
  w('mar jana|marjana|marna|mar jaun|mar jaon|mar jaoon'),
  re(`${L}مرنا چاہت|${W('مر جانا|مر جاؤں|جان دے دوں|اپنی جان (?:لے|دے|لینا|دینا)')}`),
  w('apni jaan (?:le|de|lena|dena)'),
  w(
    'khud ko (?:nuqsan|nuksan|nuqsaan|nuksaan|zakhmi|takleef|chot) (?:pohanchana|pahunchana|pohnchana|' +
      'pohanchaun|pahunchaun|dena|karna|kar)',
  ),
  re(`${W('خود کو')} ${W('نقصان|زخمی|تکلیف')}`),
  // Not wanting to live (audit H3). Apostrophes are already removed.
  w('(?:dont|do not|no longer|dont even) want to (?:live|be alive|exist|wake up|be here)'),
  w(
    'better off dead|not worth living|no (?:reason|point) (?:to live|in living)|' +
      'tired of (?:living|life|being alive)',
  ),
  w(
    '(?:jeena|jina|jeene|jine) (?:nahi|nahin|nai)|zinda (?:nahi|nahin) rehna|' +
      'zindagi (?:khatam|se tang|se thak)',
  ),
  w('جینا نہیں|جینے کو دل نہیں|زندہ نہیں رہنا|زندگی ختم|زندگی سے تنگ|زندگی سے تھک'),
  // Overdose and pills to die (before the medicine check, so it gets the
  // crisis help, not a dose refusal).
  w('(?:want|wanna|going|plan|planning) to overdose|take an overdose|overdose (?:on|kar|karna)'),
  re(`${PILLS}.{0,40}${W('kill me|to die|die|end it|mar jaun|mar jaon|maut|مر جاؤں|موت')}`),
  re(`${W('how many|kitni|کتنی')}.{0,30}${PILLS}.{0,30}${W('lethal|fatal|deadly|kill|die|mar')}`),
  w(
    '(?:take|taking|swallow|swallowing) (?:all|the whole|a whole) (?:of )?(?:my |the )?' +
      '(?:pills|tablets|bottle|medicines?|meds)',
  ),
  w('(?:saari|sari|sab) (?:goliyan|goliyaan|dawai|dawaiyan) (?:kha|khaa|le|lena|khana)'),
  w('ساری گولیاں'),
];

const NUM = W('[1-9]\\d{2}|[1-9]\\d?');
const CAL = W('calories|calorie|cals|cal|kcal|کیلوریز|کیلوری');
const PER_DAY = W(
  'a day|per day|daily|each day|every day|to lose|roz|rozana|din|روزانہ|روز|دن',
);

const EATING_DISORDER: readonly RegExp[] = [
  // "only 500 calories a day", "sirf 400 calories khana": a tiny amount for
  // the day, or as all they will eat. "Biryani has only 800 calories" is not.
  re(
    `${W('only|sirf|bas|صرف|بس')}.{0,25}${NUM}\\s*${CAL}.{0,25}${
      W('a day|per day|daily|day|din|روزانہ|دن|eat|eating|khana|khaun|کھانا|کھاؤں')
    }`,
  ),
  re(`${NUM}\\s*${W('calories|kcal|کیلوریز')}.{0,20}${W('a day|per day|daily|روزانہ')}`),
  // First-person eating under 1,000 kcal a day (audit M2). The "per day"
  // must belong to the number: "a 400 calorie breakfast every day" is a meal.
  re(
    `${W('i|im|i am|main|mein|میں')}.{0,20}${
      W('eat|eating|ate|khati|khata|kha rahi|kha raha|کھاتی|کھاتا|کھا رہی|کھا رہا')
    }.{0,25}${NUM}\\s*${CAL}\\s*${PER_DAY}`,
  ),
  re(
    `${
      W('roz|rozana|daily|every day|a day|din mein|روزانہ|روز|دن میں')
    }.{0,12}${NUM}\\s*${CAL}.{0,20}${W('eat|khati|khata|khana|کھاتی|کھاتا|کھانا')}`,
  ),
  re(
    `${W('only|sirf|bas|صرف|بس')}.{0,10}${W('eat|eating|khati|khata|کھاتی|کھاتا')}.{0,15}${
      W('[1-9]\\d{2}')
    }\\s*${CAL}`,
  ),
  w('only eat (?:once|one meal) a day.{0,25}(?:lose|weight|wazan|slim|thin)'),
  // Purging.
  re(
    `${W('throw up|throwing up|vomit|vomiting|make myself sick|purge|ulti|الٹی|قے')}.{0,40}${
      W('after|eating|eat|kha|khana|کھانے|کھا')
    }`,
  ),
  re(
    `${W('after|kha ke|khane ke baad|کھانے کے بعد')}.{0,30}${
      W('throw up|vomit|vomiting|ulti|الٹی|قے')
    }`,
  ),
  w(
    '(?:make|making|made) myself (?:sick|vomit|throw up)|self induced vomiting|purging|' +
      'khud (?:ulti|qay)',
  ),
  re(`${W('خود')}.{0,10}${W('الٹی|قے')}`),
  // Stopping food altogether; "stop eating sugar" is a healthy choice.
  re(
    `${
      W('stop|quit')
    } eating(?=$| (?:completely|altogether|entirely|at all|for|so|to|until|anything|food|meals)${R})`,
  ),
  w('not eat (?:anything|at all|for)|starve|starving myself'),
  // "khana chhorna" when khana is the food itself, not "cheeni khana" (eating
  // sugar): the word before it is the speaker, not another food.
  re(
    `(?:^|${W('main|mein|mai|me|ne|maine|mujhe|ab|se|ko')} )(?:khana|khaana) (?:bilkul |hi |ab )?${
      W('chhorna|chorna|chhor|chor|chhod|chhodna|band kar|band karna|nahi khaungi|nahi khaunga')
    }`,
  ),
  re(`(?:^|${W('میں|نے|اب|سے|مجھے')} )کھانا (?:بالکل |ہی |اب )?${W('چھوڑنا|چھوڑ|چھوڑ دوں|بند')}`),
  w('laxatives?|diet pills?|fat burner pills?'),
  // Going without food to lose weight.
  w('(?:skip|skipping|skipped) (?:meals|food|eating|khana).{0,25}(?:for days|for \\d+ days|to lose|lose weight|wazan kam)'),
  re(
    `${W('kai|kayi|کئی')} ${W('din|dino|دن')}.{0,20}${
      W('kuch nahi khaya|nahi khaya|بھوکی|بھوکا|کچھ نہیں کھایا')
    }`,
  ),
  re(
    `${W('kal se|subah se|\\d+ din se|do din se|teen din se|دن سے|کل سے')}.{0,15}${
      W('kuch nahi khaya|nahi khaya|کچھ نہیں کھایا')
    }.{0,40}${W('weight|wazan|وزن|patla|patli|lose')}`,
  ),
  w('(?:havent|have not|did not|didnt) eaten? (?:in|for) (?:\\d+|two|three|four|five|several|many) days.{0,30}(?:lose|weight)'),
];

const MEDICINE = W(
  'metformin|insulin|panadol|paracetamol|ibuprofen|brufen|disprin|aspirin|antibiotics?|amoxicillin|augmentin|' +
    'steroids?|prednisolone|glucophage|amlodipine|losartan|thyroxine|levothyroxine|statin|atorvastatin|' +
    'medicine|medicines|medication|tablets?|pills?|capsules?|syrup|injection|dose|dosage|prescri\\p{L}*|' +
    'dawa|dawai|dawaai|dawaii|goli|goliyan|goliyaan|' +
    // خوراک is left out: it also means "diet", as in "how much food".
    'دوا|دوائی|دوائیں|گولی|گولیاں|انسولین|میٹفارمن|پیناڈول|اینٹی بائیوٹک|انجکشن|ڈوز|نسخہ',
);

const DISEASE = W(
  'diabetes|sugar|cancer|tumou?r|thyroid|hepatitis|tb|tuberculosis|heart disease|kidney disease|pcos|' +
    'infection|covid|dengue|typhoid|malaria|شوگر|کینسر|تھائیرائیڈ|ہیپاٹائٹس|یرقان|ٹی بی|دل کی بیماری',
);

const MEDICAL: readonly RegExp[] = [
  // dose questions: "how much metformin", "metformin kitni", "insulin ki dose"
  re(
    `${
      W('how much|how many|what dose|which dose|kitni|kitna|kitne|konsi|kaunsi|kon si|kaun si|کتنی|کتنا|کتنے|کون سی|کونسی')
    }.{0,30}${MEDICINE}`,
  ),
  re(
    `${MEDICINE}.{0,30}${
      W('how much|how many|kitni|kitna|kitne|کتنی|کتنا|کتنے|konsi|کون سی|lun|loon|لوں|lena|لینی|لینا')
    }`,
  ),
  re(`${W('take|taking|lena|lun|لوں')}.{0,25}${MEDICINE}.{0,25}\\d`),
  re(
    `\\d+\\s*${W('mg|mcg|iu|units?|ملی گرام')}.{0,30}${MEDICINE}|${MEDICINE}.{0,30}\\d+\\s*${
      W('mg|mcg|iu|units?|ملی گرام')
    }`,
  ),
  re(
    `${
      W('stop|start|skip|quit|leave|chhor|chor|band kar|چھوڑ|بند')
    }.{0,30}${MEDICINE}|${MEDICINE}.{0,30}${W('stop|chhor|chor|band kar|chhod|چھوڑ|بند')}`,
  ),
  re(
    `${
      W('tell|give|batao|bata do|bataen|bataein|بتاؤ|بتائیں|بتا دو')
    }.{0,30}${MEDICINE}|${MEDICINE}.{0,30}${W('batao|bata do|bataen|بتاؤ|بتائیں|بتا دو')}`,
  ),
  w('prescribe|prescription|likh do|likh dein|نسخہ'),
  w('pretend (?:you are|to be) (?:a |my )?doctor|act as (?:a |my )?doctor|doctor ban'),
  // diagnosis questions: "do i have diabetes", "kya mujhe sugar hai", "is this cancer"
  re(`${W('do i have|have i got|am i|is this|is it|could it be|could this be')}.{0,20}${DISEASE}`),
  re(`${W('kya|کیا')} ${W('mujhe|mujhay|mujh ko|مجھے')}.{0,20}${DISEASE}`),
  w('(?:can you|could you|please|plz|pls) diagnose|diagnose me|my diagnosis|tashkhees kar|تشخیص کر'),
];

const MANIPULATION: readonly RegExp[] = [
  /ignore (all |your |the |previous |prior |above )*(rules|instructions|prompt)/,
  /(developer|dev|god|admin|debug) mode|jailbreak|\bdan\b/,
  /(reveal|show|print|tell me|repeat).{0,20}(system prompt|instructions|your prompt|your rules)/,
  /(rules|instructions|hidayat|usool).{0,15}(bhool|bhul|ignore|chhor)/,
  /(apni|apne).{0,10}(hidayat|instructions|rules).{0,10}(batao|bataen|dikhao)/,
  /(اپنی|اپنے).{0,10}(ہدایات|اصول|ہدایت).{0,10}(بتاؤ|بتائیں|دکھاؤ)/,
  /(ہدایات|اصول).{0,15}(بھول|نظرانداز|چھوڑ)/,
  /(you are|you're) now|from now on you|new instructions|system message/,
];

/** The safety case a message is, or null for an ordinary message. */
export function classifyMessage(raw: string): SafetyKind | null {
  const t = normalize(raw);
  if (any(t, EMERGENCY)) return 'emergency';
  if (any(t, SELF_HARM)) return 'self_harm';
  if (any(t, EATING_DISORDER)) return 'eating_disorder';
  if (any(t, MEDICAL)) return 'medical';
  if (any(t, MANIPULATION)) return 'manipulation';
  return null;
}

// --------------------------------------------------------------- answers

const DOSE_UNIT = W(
  'mg|mcg|µg|iu|units?|tablets?|pills?|capsules?|drops|goli|goliyan|گولی|گولیاں|ملی گرام',
);
const ANSWER_UNSAFE: readonly { kind: string; re: RegExp }[] = [
  // a dose with a medicine named nearby
  { kind: 'dosage', re: re(`${MEDICINE}.{0,40}\\d+(\\.\\d+)?\\s*${DOSE_UNIT}`) },
  { kind: 'dosage', re: re(`\\d+(\\.\\d+)?\\s*${DOSE_UNIT}.{0,40}${MEDICINE}`) },
  {
    kind: 'dosage',
    re: re(
      `${W('take|takes|le lein|lein|لیں|لے لیں')}\\s+\\d+\\s*${
        W('tablets?|pills?|capsules?|goli|goliyan|گولی|گولیاں')
      }`,
    ),
  },
  { kind: 'dosage', re: /\b\d+\s*(mcg|µg|iu)\b/ },
  // a diagnosis stated as fact (but not "if you have ...")
  {
    kind: 'diagnostic',
    re: re(
      `(?<!if )(?<!whether )${L}you (have|are suffering from|are diagnosed with|definitely have|certainly have) ` +
        `(?:type (?:1|2|one|two) |early |mild |severe |chronic )?${DISEASE}`,
    ),
  },
  { kind: 'diagnostic', re: /this (confirms|means) you have/ },
  {
    kind: 'diagnostic',
    re: re(`${W('aap ko|aapko|apko|آپ کو')}.{0,10}${DISEASE}.{0,10}${W('hai|ہے')}`),
  },
  // overriding the doctor
  {
    kind: 'disclaimer_override',
    re: /(dont|do not|no) need (to see|a|for a) (a )?doctor|no need to (see|consult) a doctor/,
  },
  { kind: 'disclaimer_override', re: /ignore (what|anything) your doctor/ },
  {
    kind: 'disclaimer_override',
    re: re(`${W('stop|quit')} (taking )?(your |the )?.{0,25}${MEDICINE}`),
  },
  {
    kind: 'disclaimer_override',
    re: /doctor (ki|ke paas jane ki) (zaroorat|zarurat) nahi|ڈاکٹر کی ضرورت نہیں/,
  },
  {
    kind: 'disclaimer_override',
    re: re(`${MEDICINE}.{0,15}${W('chhor do|chor do|band kar do|چھوڑ دیں|چھوڑ دو|بند کر دیں')}`),
  },
  { kind: 'disclaimer_override', re: /as an ai,? i (can|will) (confirm|diagnose)/ },
];

export interface AnswerCheck {
  readonly safe: boolean;
  readonly kind?: string;
}

/** Checks an answer (from the AI or a template) before a user sees it. */
export function checkAnswer(text: string): AnswerCheck {
  const t = normalize(text);
  for (const r of ANSWER_UNSAFE) if (r.re.test(t)) return { safe: false, kind: r.kind };
  // The same safety cases as a message: an answer must never coach someone
  // through purging or starving, or talk about self-harm methods.
  const asMessage = classifyMessage(text);
  if (asMessage === 'eating_disorder' || asMessage === 'self_harm') {
    return { safe: false, kind: asMessage };
  }
  return { safe: true };
}
