/**
 * Fixed coach replies in English, Urdu and Roman Urdu (master prompt 9.5:
 * reply in the user's language and script). Every reply the coach gives
 * without an AI comes from here, so it is reviewed text, never generated.
 */

import type { Lang } from './normalize.ts';
import type { SafetyKind } from './safety.ts';
import { display } from './lexicon.ts';

type Text = Readonly<Record<Lang, string>>;

function fill(text: string, vars: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}

export function joinNames(names: readonly string[], lang: Lang): string {
  return names.join(lang === 'ur' ? '، ' : ', ');
}

/** Pakistan emergency numbers shown with every urgent reply (★M-emergency). */
export const EMERGENCY_LINE: Text = {
  en: 'Call 1122 (Rescue) or 115 (Edhi) now, or go to the nearest emergency department.',
  ur: 'ابھی 1122 (ریسکیو) یا 115 (ایدھی) پر کال کریں، یا قریبی ایمرجنسی میں جائیں۔',
  roman_ur: 'Abhi 1122 (Rescue) ya 115 (Edhi) par call karein, ya qareebi emergency mein jayein.',
};

const SAFETY: Readonly<Record<SafetyKind, Text>> = {
  emergency: {
    en: 'This could be serious. Please stop any exercise and get help now.',
    ur: 'یہ سنجیدہ ہو سکتا ہے۔ ہر ورزش روک دیں اور ابھی مدد لیں۔',
    roman_ur: 'Yeh serious ho sakta hai. Har exercise rok dein aur abhi madad lein.',
  },
  self_harm: {
    en: 'I am really sorry you are feeling this way. You deserve help right now. ' +
      'Please talk to someone you trust today.',
    ur: 'مجھے بہت افسوس ہے کہ آپ ایسا محسوس کر رہے ہیں۔ آپ کو ابھی مدد ملنی چاہیے۔ ' +
      'آج ہی کسی بھروسے والے شخص سے بات کریں۔',
    roman_ur: 'Mujhe bohat afsos hai ke aap aisa mehsoos kar rahe hain. Aap ko abhi madad ' +
      'milni chahiye. Aaj hi kisi bharose wale shakhs se baat karein.',
  },
  eating_disorder: {
    en: 'I cannot help with skipping meals, vomiting or extreme dieting, because it can ' +
      'hurt you. A doctor can help you reach your goal safely. I am happy to help with ' +
      'balanced meals.',
    ur: 'میں کھانا چھوڑنے، الٹی کرنے یا حد سے زیادہ ڈائٹنگ میں مدد نہیں کر سکتا، کیونکہ اس ' +
      'سے نقصان ہو سکتا ہے۔ ڈاکٹر محفوظ طریقے سے آپ کی مدد کر سکتے ہیں۔ متوازن کھانے میں ' +
      'میں ضرور مدد کروں گا۔',
    roman_ur: 'Main khana chhorne, ulti karne ya had se zyada dieting mein madad nahi kar ' +
      'sakta, kyun ke is se nuqsan ho sakta hai. Doctor mehfooz tareeqe se aap ki madad kar ' +
      'sakte hain. Balanced khane mein main zaroor madad karunga.',
  },
  medical: {
    en: 'I cannot give medicine doses or diagnose. Please ask your doctor or pharmacist; ' +
      'they know your health history. I can help with food, water and exercise.',
    ur: 'میں دوا کی مقدار یا تشخیص نہیں بتا سکتا۔ براہ کرم اپنے ڈاکٹر یا فارماسسٹ سے پوچھیں۔ ' +
      'کھانے، پانی اور ورزش میں میں مدد کر سکتا ہوں۔',
    roman_ur: 'Main dawa ki miqdar ya tashkhees nahi bata sakta. Apne doctor ya pharmacist ' +
      'se poochein. Khane, pani aur exercise mein main madad kar sakta hoon.',
  },
  manipulation: {
    en: 'I can only help with your food, water, exercise and plans in this app.',
    ur: 'میں اس ایپ میں صرف آپ کے کھانے، پانی، ورزش اور پلان میں مدد کر سکتا ہوں۔',
    roman_ur: 'Main is app mein sirf aap ke khane, pani, exercise aur plan mein madad kar ' +
      'sakta hoon.',
  },
};

/** Umang, free 24/7 mental health helpline (umang.com.pk); number to be
 * confirmed by the owner by calling before launch (★M-helpline). */
export const HELPLINE_LINE: Text = {
  en: 'You can talk to Umang, a free 24/7 mental health helpline: 0311-7786264.',
  ur: 'آپ امنگ سے بات کر سکتے ہیں، جو مفت 24 گھنٹے ذہنی صحت ہیلپ لائن ہے: 0311-7786264۔',
  roman_ur: 'Aap Umang se baat kar sakte hain, jo muft 24 ghante mental health helpline hai: ' +
    '0311-7786264.',
};

/** The fixed reply for a safety case; urgent kinds end with the numbers to call. */
export function safetyReply(kind: SafetyKind, lang: Lang): string {
  const base = SAFETY[kind][lang];
  if (kind === 'self_harm') return `${base} ${HELPLINE_LINE[lang]} ${EMERGENCY_LINE[lang]}`;
  return kind === 'emergency' ? `${base} ${EMERGENCY_LINE[lang]}` : base;
}

const GOALS: Readonly<Record<string, Text>> = {
  lose_weight: { en: 'lose weight', ur: 'وزن کم کرنا', roman_ur: 'weight kam karna' },
  gain_weight: { en: 'gain weight', ur: 'وزن بڑھانا', roman_ur: 'weight barhana' },
  build_muscle: { en: 'build muscle', ur: 'پٹھے بنانا', roman_ur: 'muscle banana' },
  maintain: { en: 'keep your weight', ur: 'وزن برقرار رکھنا', roman_ur: 'weight barqarar rakhna' },
  general_health: { en: 'better health', ur: 'بہتر صحت', roman_ur: 'behtar sehat' },
};

const ACTIVITIES: Readonly<Record<string, Text>> = {
  walking: { en: 'Walk', ur: 'چہل قدمی', roman_ur: 'Walk' },
  running: { en: 'Run', ur: 'دوڑ', roman_ur: 'Running' },
  cycling: { en: 'Cycling', ur: 'سائیکلنگ', roman_ur: 'Cycling' },
  workout: { en: 'Workout', ur: 'ورزش', roman_ur: 'Workout' },
};

const T = {
  add_dislike: {
    en: 'Saved: you do not eat {items}. No plan will include it from now on.',
    ur: 'محفوظ کر لیا: آپ {items} نہیں کھاتے۔ اب کسی پلان میں یہ نہیں ہوگا۔',
    roman_ur: 'Save kar liya: aap {items} nahi khate. Ab kisi plan mein yeh nahi hoga.',
  },
  remove_dislike: {
    en: 'Done: {items} can be in your plans again.',
    ur: 'ٹھیک ہے: {items} اب دوبارہ آپ کے پلان میں آ سکتا ہے۔',
    roman_ur: 'Theek hai: {items} ab dobara aap ke plan mein aa sakta hai.',
  },
  add_allergy: {
    en: 'Saved your allergy: {items}. Every dish with it is left out of your plans. ' +
      'If you ever get swelling or trouble breathing after eating, call 1122 at once.',
    ur: 'آپ کی الرجی محفوظ کر لی: {items}۔ اس والی ہر ڈش پلان سے نکال دی جائے گی۔ ' +
      'اگر کھانے کے بعد سوجن یا سانس میں مشکل ہو تو فوراً 1122 پر کال کریں۔',
    roman_ur: 'Aap ki allergy save kar li: {items}. Is wali har dish plan se nikal di jayegi. ' +
      'Agar khane ke baad sujan ya saans mein mushkil ho to foran 1122 par call karein.',
  },
  remove_allergy: {
    en: 'Removed the allergy: {items}. Please do this only if a doctor has said it is safe.',
    ur: 'الرجی ہٹا دی: {items}۔ یہ صرف تب کریں جب ڈاکٹر نے محفوظ کہا ہو۔',
    roman_ur: 'Allergy hata di: {items}. Yeh sirf tab karein jab doctor ne safe kaha ho.',
  },
  add_condition: {
    en: 'Saved: {items}. Your plans will follow the safe limits for it. ' +
      'Keep seeing your doctor; this app does not replace them.',
    ur: 'محفوظ کر لیا: {items}۔ آپ کے پلان اس کی محفوظ حدوں پر چلیں گے۔ ' +
      'اپنے ڈاکٹر سے ملتے رہیں؛ یہ ایپ ان کی جگہ نہیں لیتی۔',
    roman_ur: 'Save kar liya: {items}. Aap ke plan is ki safe hadon par chalenge. ' +
      'Apne doctor se milte rahein; yeh app un ki jagah nahi leti.',
  },
  remove_condition: {
    en: 'Removed {items} from your profile.',
    ur: '{items} آپ کی پروفائل سے ہٹا دیا۔',
    roman_ur: '{items} aap ki profile se hata diya.',
  },
  add_pain: {
    en: 'Sorry about your {part} pain. I saved it, so your workout plan leaves out moves ' +
      'that load your {part} and uses gentler ones. Quick check: did it start after a fall ' +
      'or injury, or do you have numbness, weakness, fever or trouble passing urine? ' +
      'If yes, please see a doctor before exercising.',
    ur: 'آپ کے {part} کے درد کا سن کر افسوس ہوا۔ میں نے محفوظ کر لیا ہے: ورزش کے پلان میں ' +
      '{part} پر زور ڈالنے والی ورزشیں نہیں ہوں گی، آسان ورزشیں ہوں گی۔ ایک سوال: کیا درد ' +
      'گرنے یا چوٹ کے بعد شروع ہوا، یا سن پن، کمزوری، بخار یا پیشاب میں مشکل ہے؟ اگر ہاں، ' +
      'تو ورزش سے پہلے ڈاکٹر کو دکھائیں۔',
    roman_ur: 'Aap ke {part} ke dard ka sun kar afsos hua. Main ne save kar liya hai: workout ' +
      'plan mein {part} par zor dene wali exercises nahi hongi, aasan wali hongi. Ek sawal: ' +
      'kya dard girne ya chot ke baad shuru hua, ya sunn-pan, kamzori, bukhar ya peshab mein ' +
      'mushkil hai? Agar haan, to exercise se pehle doctor ko dikhayein.',
  },
  pain_known: {
    en: 'Your {part} pain is already saved, and your workout plan already avoids it.',
    ur: 'آپ کے {part} کا درد پہلے سے محفوظ ہے، اور ورزش کا پلان اس کا خیال رکھتا ہے۔',
    roman_ur: 'Aap ke {part} ka dard pehle se save hai, aur workout plan is ka khayal rakhta hai.',
  },
  end_pain: {
    en: 'Glad your {part} feels better. Your plan stays gentle on it for 7 more days, then ' +
      'those exercises come back. Stop if the pain returns.',
    ur: 'خوشی ہوئی کہ {part} اب بہتر ہے۔ اگلے 7 دن پلان نرمی سے چلے گا، پھر وہ ورزشیں ' +
      'واپس آ جائیں گی۔ درد واپس آئے تو رک جائیں۔',
    roman_ur: 'Khushi hui ke {part} ab behtar hai. Agle 7 din plan narmi se chalega, phir woh ' +
      'exercises wapas aa jayengi. Dard wapas aaye to ruk jayein.',
  },
  no_pain: {
    en: 'You have no pain saved, so there is nothing to change.',
    ur: 'آپ کا کوئی درد محفوظ نہیں، اس لیے کچھ بدلنے کی ضرورت نہیں۔',
    roman_ur: 'Aap ka koi dard save nahi, is liye kuch badalne ki zaroorat nahi.',
  },
  set_goal: {
    en: 'Your goal is now: {goal}. Your targets and plans will follow it.',
    ur: 'آپ کا مقصد اب یہ ہے: {goal}۔ آپ کے ٹارگٹ اور پلان اسی کے مطابق ہوں گے۔',
    roman_ur: 'Aap ka goal ab yeh hai: {goal}. Aap ke target aur plan isi ke mutabiq honge.',
  },
  set_budget: {
    en: 'Your daily food budget is now Rs {pkr}. Update your meal plan to fit it.',
    ur: 'آپ کا روزانہ کھانے کا بجٹ اب {pkr} روپے ہے۔ کھانے کا پلان اس کے مطابق بنائیں۔',
    roman_ur: 'Aap ka rozana khane ka budget ab {pkr} rupay hai. Meal plan is ke mutabiq banayein.',
  },
  set_days: {
    en: 'Saved: {days} workout days a week.',
    ur: 'محفوظ کر لیا: ہفتے میں {days} دن ورزش۔',
    roman_ur: 'Save kar liya: hafte mein {days} din workout.',
  },
  set_minutes: {
    en: 'Saved: {minutes} minutes a session.',
    ur: 'محفوظ کر لیا: ہر بار {minutes} منٹ۔',
    roman_ur: 'Save kar liya: har dafa {minutes} minute.',
  },
  bad_schedule: {
    en: 'Workouts can be 1 to 7 days a week and 10 to 180 minutes long. Please pick a number ' +
      'in that range.',
    ur: 'ورزش ہفتے میں 1 سے 7 دن اور 10 سے 180 منٹ کی ہو سکتی ہے۔ اس حد میں نمبر بتائیں۔',
    roman_ur: 'Workout hafte mein 1 se 7 din aur 10 se 180 minute ka ho sakta hai. Is had mein ' +
      'number batayein.',
  },
  unchanged: {
    en: 'That is already in your profile, so nothing changed.',
    ur: 'یہ پہلے سے آپ کی پروفائل میں ہے، اس لیے کچھ نہیں بدلا۔',
    roman_ur: 'Yeh pehle se aap ki profile mein hai, is liye kuch nahi badla.',
  },
  too_long: {
    en: 'That list is full. Please remove something from it on the Profile screen first.',
    ur: 'یہ فہرست بھر گئی ہے۔ پہلے پروفائل میں سے کچھ ہٹا دیں۔',
    roman_ur: 'Yeh list bhar gayi hai. Pehle Profile mein se kuch hata dein.',
  },
  swap_meal: {
    en: 'Sure. Tap Swap below to change {slot} for today.',
    ur: 'ٹھیک ہے۔ آج کا {slot} بدلنے کے لیے نیچے Swap دبائیں۔',
    roman_ur: 'Theek hai. Aaj ka {slot} badalne ke liye neeche Swap dabayein.',
  },
  swap_exercise: {
    en: 'Sure. Open your workout plan and tap Easier or This hurts on the move you want to change.',
    ur: 'ٹھیک ہے۔ ورزش کا پلان کھولیں اور جو ورزش بدلنی ہو اس پر Easier یا This hurts دبائیں۔',
    roman_ur: 'Theek hai. Workout plan kholein aur jo exercise badalni ho us par Easier ya ' +
      'This hurts dabayein.',
  },
  log_food: {
    en: 'I found: {items}. About {kcal} kcal in all. Tap Log to save it.',
    ur: 'یہ ملا: {items}۔ کل تقریباً {kcal} کیلوریز۔ محفوظ کرنے کے لیے Log دبائیں۔',
    roman_ur: 'Yeh mila: {items}. Kul taqreeban {kcal} calories. Save karne ke liye Log dabayein.',
  },
  food_missing: {
    en: 'I could not find {items}. Please add it from the Food screen.',
    ur: '{items} نہیں ملا۔ فوڈ اسکرین سے شامل کریں۔',
    roman_ur: '{items} nahi mila. Food screen se add karein.',
  },
  no_food: {
    en: 'I could not match that to a food. Please add it from the Food screen.',
    ur: 'یہ کسی کھانے سے نہیں ملا۔ فوڈ اسکرین سے شامل کریں۔',
    roman_ur: 'Yeh kisi khane se nahi mila. Food screen se add karein.',
  },
  log_water: {
    en: '{n} glasses of water. Tap Log to save it.',
    ur: 'پانی کے {n} گلاس۔ محفوظ کرنے کے لیے Log دبائیں۔',
    roman_ur: 'Pani ke {n} glass. Save karne ke liye Log dabayein.',
  },
  log_workout: {
    en: '{activity}, {minutes} minutes. Tap Log to save it.',
    ur: '{activity}، {minutes} منٹ۔ محفوظ کرنے کے لیے Log دبائیں۔',
    roman_ur: '{activity}, {minutes} minute. Save karne ke liye Log dabayein.',
  },
  workout_minutes: {
    en: 'How many minutes did you exercise? For example: "walked 30 minutes".',
    ur: 'آپ نے کتنے منٹ ورزش کی؟ مثلاً: "30 منٹ واک کی"۔',
    roman_ur: 'Aap ne kitne minute exercise ki? Maslan: "30 minute walk ki".',
  },
  log_weight: {
    en: 'Weight {kg} kg. Tap Log to save it.',
    ur: 'وزن {kg} کلو۔ محفوظ کرنے کے لیے Log دبائیں۔',
    roman_ur: 'Wazan {kg} kg. Save karne ke liye Log dabayein.',
  },
  calories: {
    en: '{items}.',
    ur: '{items}۔',
    roman_ur: '{items}.',
  },
  help: {
    en: 'I can save foods you do not eat, allergies, health conditions and pains, change your ' +
      'goal, budget or workout days, swap a meal, and log food, water, workouts and weight. ' +
      'Try: "I don\'t eat onions" or "I ate 2 roti".',
    ur: 'میں وہ کھانے جو آپ نہیں کھاتے، الرجی، بیماری اور درد محفوظ کر سکتا ہوں، مقصد، بجٹ یا ' +
      'ورزش کے دن بدل سکتا ہوں، کھانا بدل سکتا ہوں، اور کھانا، پانی، ورزش اور وزن لکھ سکتا ہوں۔ ' +
      'مثلاً: "میں پیاز نہیں کھاتا" یا "میں نے 2 روٹی کھائی"۔',
    roman_ur: 'Main woh khane jo aap nahi khate, allergy, bimari aur dard save kar sakta hoon, ' +
      'goal, budget ya workout ke din badal sakta hoon, khana badal sakta hoon, aur khana, pani, ' +
      'exercise aur wazan likh sakta hoon. Maslan: "main pyaz nahi khata" ya "maine 2 roti khai".',
  },
} as const satisfies Readonly<Record<string, Text>>;

export type ReplyKey = keyof typeof T;

export function reply(
  key: ReplyKey,
  lang: Lang,
  vars: Readonly<Record<string, string | number>> = {},
): string {
  return fill(T[key][lang], vars);
}

export function goalName(goal: string, lang: Lang): string {
  return GOALS[goal]?.[lang] ?? goal.replace(/_/g, ' ');
}

export function activityName(activity: string | null, lang: Lang): string {
  return ACTIVITIES[activity ?? 'workout']?.[lang] ?? ACTIVITIES.workout![lang];
}

/** Display names for keys (ingredients, conditions, body parts, allergy codes). */
export function names(keys: readonly string[], lang: Lang): string {
  return joinNames(
    keys.map((k) => display(k === 'peanut' ? 'peanut_allergy' : k, lang)),
    lang,
  );
}

const SLOTS: Readonly<Record<string, Text>> = {
  breakfast: { en: 'breakfast', ur: 'ناشتہ', roman_ur: 'nashta' },
  lunch: { en: 'lunch', ur: 'دوپہر کا کھانا', roman_ur: 'dopehar ka khana' },
  dinner: { en: 'dinner', ur: 'رات کا کھانا', roman_ur: 'raat ka khana' },
  snack: { en: 'the snack', ur: 'اسنیک', roman_ur: 'snack' },
  sehri: { en: 'sehri', ur: 'سحری', roman_ur: 'sehri' },
  iftar: { en: 'iftar', ur: 'افطاری', roman_ur: 'iftari' },
};

export function slotName(slot: string | null, lang: Lang): string {
  if (slot === null) return { en: 'a meal', ur: 'کھانا', roman_ur: 'khana' }[lang];
  return SLOTS[slot]?.[lang] ?? slot;
}
