import { assert, assertEquals } from '@std/assert';
import { parseCsv } from '../plan/_testing.ts';
import { LOG_FOODS } from './lexicon.ts';
import { FOOD_SOURCES } from './foods.ts';
import { activePains, karachiToday } from '../plan/profile.ts';

const OUT = new URL('../../../../data/out/', import.meta.url);

/** Food words with no plain, trustworthy row: the coach names them instead of guessing. */
const UNMAPPED: string[] = [];

Deno.test('every chat food word points at a real row with calories, or is knowingly unmapped', () => {
  const foods = new Map(
    parseCsv(Deno.readTextFileSync(new URL('foods.csv', OUT))).map((r) => [r.key!, r]),
  );
  const recipes = new Map(
    parseCsv(Deno.readTextFileSync(new URL('recipes.csv', OUT))).map((r) => [r.source_key!, r]),
  );
  for (const word of Object.keys(LOG_FOODS)) {
    const src = FOOD_SOURCES[word];
    if (src === undefined) {
      assert(UNMAPPED.includes(word), `${word} has no source and is not listed as unmapped`);
      continue;
    }
    if (src.table === 'foods') {
      const row = foods.get(src.key);
      assert(row, `${word}: food ${src.key} not in data/out`);
      assert(Number(row.kcal_100g) > 0 && Number(row.portion_grams) > 0, `${word}: no calories`);
    } else {
      const row = recipes.get(src.key);
      assert(row, `${word}: recipe ${src.key} not in data/out`);
      assert(Number(row.calories_per_serving) > 0, `${word}: no calories`);
    }
  }
  for (const word of Object.keys(FOOD_SOURCES)) {
    assert(word in LOG_FOODS, `${word} is not a chat word`);
  }
});

Deno.test('a pain that is getting better stays respected for 7 days, then drops', () => {
  const rows = [
    { body_part: 'knee', note: null, since: null },
    { body_part: 'back', note: 'recovering', since: '2026-12-20' },
    { body_part: 'neck', note: 'recovering', since: '2026-12-10' },
    { body_part: 'other', note: null, since: null },
  ];
  assertEquals(activePains(rows, '2026-12-24'), ['knee', 'back']);
  assertEquals(activePains(rows, '2026-12-26'), ['knee', 'back']);
  assertEquals(activePains(rows, '2026-12-27'), ['knee']);
});

Deno.test('karachiToday is UTC+5', () => {
  assertEquals(karachiToday(Date.parse('2026-12-24T18:59:00Z')), '2026-12-24');
  assertEquals(karachiToday(Date.parse('2026-12-24T19:00:00Z')), '2026-12-25');
});
