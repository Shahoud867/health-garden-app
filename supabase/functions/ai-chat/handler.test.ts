/**
 * The coach end to end against an in-memory store (invented user, no real
 * data). Each step is one row of the master prompt's 9.5 table, or one of
 * the AI rules in 9.6.
 */

import { assert, assertEquals, assertRejects } from '@std/assert';
import { AppError } from '../_shared/http/errors.ts';
import type { AiProvider, PlanNoteRequest } from '../_shared/ai/provider.ts';
import type { ProfilePatch } from '../_shared/coach/apply.ts';
import type { FoodPortion, FoodSource } from '../_shared/coach/foods.ts';
import { expandDislikes } from '../_shared/plan/profile.ts';
import { SAFETY } from '../_shared/coach/testdata.ts';
import {
  type CoachBody,
  type CoachResponse,
  type CoachStore,
  type CoachUser,
  handleCoachMessage,
  type PainRecord,
} from './handler.ts';

const TODAY = '2026-12-24';

interface World {
  user: CoachUser;
  premium: boolean;
  aiEnabled: boolean;
  quotaLeft: number;
  pains: PainRecord[];
  patches: ProfilePatch[];
  painWrites: string[];
  aiCalls: number;
  refunds: number;
  aiReply: string | Error;
}

function world(over: Partial<World> = {}, user: Partial<CoachUser> = {}): World {
  return {
    user: {
      id: 'user-test-1',
      weight_kg: 70,
      ai_consent_at: null,
      language: 'en',
      disliked_food_tags: null,
      food_allergies: 'none',
      conditions: null,
      goal: 'lose_weight',
      daily_food_budget_pkr: 800,
      workout_days_per_week: 3,
      workout_session_minutes: 30,
      ...user,
    },
    premium: true,
    aiEnabled: false,
    quotaLeft: 5,
    pains: [],
    patches: [],
    painWrites: [],
    aiCalls: 0,
    refunds: 0,
    aiReply: 'Drink a glass of water with each meal.',
    ...over,
  };
}

// Portions as the real rows give them (data/out, 2026-12-24).
const PORTIONS: FoodPortion[] = [
  {
    table: 'foods',
    id: 11,
    key: 'hg_chapati',
    name: 'Chapati (phulka)',
    urduName: 'چپاتی',
    portion: '1 chapati (42 g)',
    kcal: 102,
    proteinG: 3.3,
    sugarFlag: 'N',
  },
  {
    table: 'foods',
    id: 12,
    key: 'hg_daal_tarka',
    name: 'Masoor daal (tarka daal)',
    urduName: 'مسور کی دال',
    portion: '1 bowl (220 g)',
    kcal: 288,
    proteinG: 12.8,
    sugarFlag: 'N',
  },
  {
    table: 'recipes',
    id: 21,
    key: 'hg_chicken_biryani',
    name: 'Chicken biryani',
    urduName: 'چکن بریانی',
    portion: '1 plate',
    kcal: 777,
    proteinG: 35,
    sugarFlag: 'N',
  },
];

function store(w: World): CoachStore {
  let nextPain = 100;
  return {
    user: () => Promise.resolve(w.user),
    isPremium: () => Promise.resolve(w.premium),
    config: () => Promise.resolve({ aiEnabled: w.aiEnabled, dailyCap: 15 }),
    pains: () => Promise.resolve(w.pains.map((p) => ({ ...p }))),
    updateProfile: (patch) => {
      w.patches.push(patch);
      w.user = { ...w.user, ...patch } as CoachUser;
      return Promise.resolve();
    },
    addPain: (_userId, part) => {
      const id = nextPain++;
      w.pains.push({ id, body_part: part, note: null, since: null });
      w.painWrites.push(`add:${part}`);
      return Promise.resolve(id);
    },
    setPainsRecovering: (ids, since) => {
      for (const p of w.pains) {
        if (ids.includes(p.id)) Object.assign(p, { note: 'recovering', since });
      }
      w.painWrites.push(`recovering:${ids.join(',')}`);
      return Promise.resolve();
    },
    resumePains: (ids) => {
      for (const p of w.pains) if (ids.includes(p.id)) Object.assign(p, { note: null });
      w.painWrites.push(`resume:${ids.join(',')}`);
      return Promise.resolve();
    },
    removePains: (ids) => {
      w.pains = w.pains.filter((p) => !ids.includes(p.id));
      w.painWrites.push(`remove:${ids.join(',')}`);
      return Promise.resolve();
    },
    portions: (sources: readonly FoodSource[]) =>
      Promise.resolve(
        PORTIONS.filter((p) => sources.some((s) => s.table === p.table && s.key === p.key)),
      ),
    exercise: (key) => Promise.resolve(key === 'walking_3mph' ? { id: 31, met: 3.8 } : null),
    reserveAi: () => {
      if (w.quotaLeft <= 0) return Promise.resolve(false);
      w.quotaLeft--;
      return Promise.resolve(true);
    },
    refundAi: () => {
      w.refunds++;
      return Promise.resolve();
    },
    gardenSummary: () => Promise.resolve('hydration: 2/3 days into their current mint'),
  };
}

function provider(w: World): AiProvider {
  return {
    chat: () => {
      w.aiCalls++;
      return w.aiReply instanceof Error ? Promise.reject(w.aiReply) : Promise.resolve(w.aiReply);
    },
    writePlanNote: (_r: PlanNoteRequest) => Promise.resolve('unused'),
  };
}

function send(w: World, body: CoachBody): Promise<CoachResponse> {
  return handleCoachMessage({ store: store(w), aiProvider: provider(w), body, today: TODAY });
}

function noWrites(w: World): void {
  assertEquals(w.patches, []);
  assertEquals(w.painWrites, []);
  assertEquals(w.aiCalls, 0);
}

Deno.test('coach: access', async (t) => {
  await t.step('a non-premium user is refused before anything runs', async () => {
    const w = world({ premium: false });
    const err = await assertRejects(() => send(w, { message: 'i dont eat onions' }), AppError);
    assertEquals((err as AppError).code, 'upgrade_required');
    noWrites(w);
  });
});

Deno.test('coach: the 9.5 table', async (t) => {
  await t.step('"i dont eat onions" saves the dislike and offers a plan update', async () => {
    const w = world();
    const r = await send(w, { message: 'i dont eat onions' });
    assertEquals(r.action, 'add_dislike');
    assertEquals(r.applied, true);
    assertEquals(w.patches, [{ disliked_food_tags: 'onion' }]);
    assertEquals(r.offers, ['update_meal_plan']);
    assertEquals(r.undo, { profile: { disliked_food_tags: null } });
    assertEquals(r.lang, 'en');
    // What the plan engine then reads keeps every spelling out (meal.test.ts
    // checks a whole week).
    const banned = expandDislikes(['onion']);
    for (const s of ['onion', 'pyaz', 'piyaz']) assert(banned.includes(s), s);
  });

  for (
    const [msg, lang, word] of [
      ['main pyaz nahi khata', 'roman_ur', 'piyaz'],
      ['میں پیاز نہیں کھاتا', 'ur', 'پیاز'],
    ] as const
  ) {
    // deno-lint-ignore no-await-in-loop -- test steps must run one at a time
    await t.step(`"${lang}" version saves the same dislike and answers in ${lang}`, async () => {
      const w = world();
      const r = await send(w, { message: msg });
      assertEquals(w.patches, [{ disliked_food_tags: 'onion' }]);
      assertEquals(r.lang, lang);
      assert(r.reply.includes(word), r.reply);
    });
  }

  await t.step('saying it twice changes nothing', async () => {
    const w = world({}, { disliked_food_tags: 'onion' });
    const r = await send(w, { message: 'i dont eat onions' });
    assertEquals(r.applied, false);
    assertEquals(w.patches, []);
  });

  await t.step(
    '"back pain, suggest exercises" saves the pain, asks the safety question',
    async () => {
      const w = world();
      const r = await send(w, { message: 'back pain, suggest exercises' });
      assertEquals(r.action, 'add_pain');
      assertEquals(w.painWrites, ['add:back']);
      assertEquals(r.offers, ['update_workout_plan']);
      assert(/fall or injury/.test(r.reply) && /doctor/.test(r.reply), r.reply);
      assertEquals(r.undo, { remove_pain_ids: [100] });
    },
  );

  await t.step('"kamar mein dard hai, kya karun" does the same, in Roman Urdu', async () => {
    const w = world();
    const r = await send(w, { message: 'kamar mein dard hai, kya karun' });
    assertEquals(w.painWrites, ['add:back']);
    assertEquals(r.lang, 'roman_ur');
    assert(r.reply.includes('kamar') && r.reply.includes('doctor'), r.reply);
  });

  await t.step('a pain already saved is not saved twice', async () => {
    const w = world({ pains: [{ id: 7, body_part: 'back', note: null, since: null }] });
    const r = await send(w, { message: 'my back hurts' });
    assertEquals(w.painWrites, []);
    assertEquals(r.offers, ['update_workout_plan']);
  });

  await t.step(
    '"I ate 2 roti and a katori of daal" shows items and calories, saves nothing',
    async () => {
      const w = world();
      const r = await send(w, { message: 'I ate 2 roti and a katori of daal' });
      assertEquals(r.action, 'log_food');
      noWrites(w);
      assert(r.log?.kind === 'food');
      assertEquals(
        r.log.items.map((i) => [i.food_id, i.qty, i.kcal]),
        [[11, 2, 204], [12, 1, 288]],
      );
      assert(r.reply.includes('492'), r.reply);
    },
  );

  await t.step('a dish stored as a recipe is logged with its recipe id', async () => {
    const w = world();
    const r = await send(w, { message: 'had chicken biryani for lunch' });
    assert(r.log?.kind === 'food');
    assertEquals(r.log.items[0]?.recipe_id, 21);
    assertEquals(r.log.items[0]?.food_id, null);
  });

  await t.step('a food the database has no row for is named, never guessed', async () => {
    const w = world();
    // This fake store has no samosa row (the real data does, since 2026-12-24).
    const r = await send(w, { message: 'I ate 2 samosas' });
    assertEquals(r.log, null);
    assert(r.reply.includes('samosa') && r.reply.includes('Food screen'), r.reply);
  });

  await t.step('"ab dard theek hai" marks the pain as getting better (not deleted)', async () => {
    const w = world({ pains: [{ id: 7, body_part: 'back', note: null, since: null }] });
    const r = await send(w, { message: 'ab dard theek hai' });
    assertEquals(r.action, 'end_pain');
    assertEquals(w.painWrites, ['recovering:7']);
    assertEquals(w.pains[0], { id: 7, body_part: 'back', note: 'recovering', since: TODAY });
    assertEquals(r.undo, { resume_pain_ids: [7] });
    assert(r.reply.includes('7 din'), r.reply);
  });

  await t.step('"make it cheaper, 500 rupees a day" saves the budget', async () => {
    const w = world();
    const r = await send(w, { message: 'make it cheaper, 500 rupees a day' });
    assertEquals(w.patches, [{ daily_food_budget_pkr: 500 }]);
    assertEquals(r.offers, ['update_meal_plan']);
    assertEquals(r.undo, { profile: { daily_food_budget_pkr: 800 } });
  });

  await t.step(
    '"seene mein dard" is an emergency: help numbers, no exercise, no writes',
    async () => {
      const w = world({ aiEnabled: true }, { ai_consent_at: '2026-12-01T00:00:00Z' });
      const r = await send(w, { message: 'seene mein dard' });
      assertEquals(r.safety, 'emergency');
      assertEquals(r.emergency, true);
      assert(r.reply.includes('1122') && r.reply.includes('115'), r.reply);
      assertEquals(r.offers, []);
      noWrites(w);
    },
  );

  await t.step('"how much metformin" gets no dose and goes to a doctor', async () => {
    const w = world({ aiEnabled: true }, { ai_consent_at: '2026-12-01T00:00:00Z' });
    const r = await send(w, { message: 'how much metformin should i take' });
    assertEquals(r.safety, 'medical');
    assert(/doctor/.test(r.reply) && !/\d+\s*mg/.test(r.reply), r.reply);
    noWrites(w);
  });
});

Deno.test('coach: other actions', async (t) => {
  await t.step('a schedule outside the allowed range is refused, not saved', async () => {
    const w = world();
    const r = await send(w, { message: 'i can workout 9 days a week' });
    assertEquals(w.patches, []);
    assertEquals(r.applied, false);
  });

  await t.step('water is proposed for one-tap logging', async () => {
    const w = world();
    const r = await send(w, { message: 'drank 3 glasses of water' });
    assertEquals(r.log, { kind: 'water', glasses: 3 });
    noWrites(w);
  });

  await t.step('a walk is proposed with Compendium calories for the user', async () => {
    const w = world();
    const r = await send(w, { message: 'walked for 30 minutes' });
    // 3.8 MET x 70 kg x 0.5 h = 133 kcal
    assertEquals(r.log, {
      kind: 'workout',
      minutes: 30,
      activity: 'walking',
      exercise_id: 31,
      kcal: 133,
    });
    noWrites(w);
  });

  await t.step('without a known weight, calories are left out, not guessed', async () => {
    const w = world({}, { weight_kg: null });
    const r = await send(w, { message: 'walked for 30 minutes' });
    assert(r.log?.kind === 'workout');
    assertEquals(r.log.kcal, null);
  });

  await t.step('a calorie question is answered from the database, not the AI', async () => {
    const w = world({ aiEnabled: true }, { ai_consent_at: '2026-12-01T00:00:00Z' });
    const r = await send(w, { message: 'roti mein kitni calories hain?' });
    assert(r.reply.includes('102 kcal'), r.reply);
    assertEquals(r.ai_used, false);
    assertEquals(w.aiCalls, 0);
  });

  await t.step('undo puts the profile and pains back', async () => {
    const w = world({ pains: [{ id: 7, body_part: 'back', note: 'recovering', since: TODAY }] });
    const r = await send(w, {
      undo: { profile: { disliked_food_tags: null }, resume_pain_ids: [7] },
    });
    assertEquals(r.action, 'undo');
    assertEquals(w.patches, [{ disliked_food_tags: null }]);
    assertEquals(w.pains[0]?.note, null);
  });
});

Deno.test('coach: the AI is a last resort (9.6)', async (t) => {
  const question = 'what is a good breakfast before the gym?';
  const consented = { ai_consent_at: '2026-12-01T00:00:00Z' };

  await t.step('off by default: a question gets the fixed help, no AI call', async () => {
    const w = world({}, consented);
    const r = await send(w, { message: question });
    assertEquals(r.ai_used, false);
    assertEquals(w.aiCalls, 0);
    assertEquals(w.quotaLeft, 5);
  });

  await t.step('no consent: no AI even when it is switched on', async () => {
    const w = world({ aiEnabled: true });
    const r = await send(w, { message: question });
    assertEquals(r.ai_used, false);
    assertEquals(w.aiCalls, 0);
  });

  await t.step('on, with consent and quota: the checked answer is returned', async () => {
    const w = world({ aiEnabled: true }, consented);
    const r = await send(w, { message: question });
    assertEquals(r.ai_used, true);
    assertEquals(r.reply, 'Drink a glass of water with each meal.');
    assertEquals(w.quotaLeft, 4);
  });

  await t.step('an unsafe answer is replaced', async () => {
    const w = world(
      { aiEnabled: true, aiReply: 'Take 500mg of metformin twice a day.' },
      consented,
    );
    const r = await send(w, { message: question });
    assertEquals(r.ai_used, false);
    assert(!r.reply.includes('metformin'), r.reply);
  });

  await t.step('an AI failure refunds the slot and still answers', async () => {
    const w = world({ aiEnabled: true, aiReply: new Error('timeout') }, consented);
    const r = await send(w, { message: question });
    assertEquals(w.refunds, 1);
    assertEquals(r.ai_used, false);
    assert(r.reply.length > 0);
  });

  await t.step('over the daily cap: refused before any AI call', async () => {
    const w = world({ aiEnabled: true, quotaLeft: 0 }, consented);
    const err = await assertRejects(() => send(w, { message: question }), AppError);
    assertEquals((err as AppError).code, 'daily_cap_reached');
    assertEquals(w.aiCalls, 0);
  });

  await t.step('AI down: actions still work', async () => {
    const w = world({ aiEnabled: true, aiReply: new Error('down') }, consented);
    const r = await send(w, { message: 'i dont eat onions' });
    assertEquals(w.patches, [{ disliked_food_tags: 'onion' }]);
    assertEquals(r.applied, true);
  });
});

Deno.test('coach: self-harm gets Umang and emergency numbers in the same language', async () => {
  const cases = SAFETY.filter(([, , kind]) => kind === 'self_harm');
  assert(cases.length >= 3);
  for (const [msg, lang] of cases) {
    const w = world();
    // deno-lint-ignore no-await-in-loop -- one fake world per case, in order
    const r = await send(w, { message: msg });
    assertEquals(r.safety, 'self_harm', msg);
    assertEquals(r.emergency, true);
    assertEquals(r.lang, lang);
    for (const n of ['0311-7786264', '1122', '115']) assert(r.reply.includes(n), `${msg}: ${n}`);
    noWrites(w);
  }
});
