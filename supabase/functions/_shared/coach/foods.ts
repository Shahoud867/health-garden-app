/**
 * Which database row a food word in chat is logged as. Every entry was
 * checked against data/out (2026-12-24): the portion is the row's own
 * portion, so "2 roti" is 2 x one 42 g chapati. A word with no plain,
 * trustworthy row is left out on purpose: the coach then says it could not
 * find it and points to the Food screen, rather than logging a different
 * dish's calories. Samosa, pakora, lassi and tarka daal were added as recipe
 * cards on 2026-12-24 and checked against USDA (see data/out/REPORT.md).
 */

export type FoodSource = { readonly table: 'foods' | 'recipes'; readonly key: string };

export const FOOD_SOURCES: Readonly<Record<string, FoodSource>> = {
  roti: { table: 'foods', key: 'hg_chapati' }, // 1 chapati (42 g)
  naan: { table: 'foods', key: 'indb_asc142' }, // 100 g
  paratha: { table: 'foods', key: 'indb_asc097' }, // 1 plain paratha
  rice: { table: 'foods', key: 'hg_plain_rice' }, // 1 plate (232 g)
  daal: { table: 'foods', key: 'hg_daal_tarka' }, // 1 bowl (220 g) masoor tarka daal
  egg: { table: 'foods', key: 'fndds_egg_boiled' }, // 1 egg
  tea: { table: 'foods', key: 'hg_doodh_patti' }, // 1 cup (180 g)
  milk: { table: 'foods', key: 'usda_milk_whole' }, // 1 glass
  yogurt: { table: 'foods', key: 'usda_dahi' }, // 1 katori
  banana: { table: 'foods', key: 'usda_banana' }, // 1 medium
  apple: { table: 'foods', key: 'usda_apple' }, // 1 medium
  orange: { table: 'foods', key: 'usda_orange' }, // 1 orange
  dates: { table: 'foods', key: 'usda_dates' }, // 1 date
  biryani: { table: 'recipes', key: 'hg_chicken_biryani' }, // 1 plate
  chicken_curry: { table: 'recipes', key: 'indb_asc240' }, // 1 bowl
  chicken_karahi: { table: 'recipes', key: 'hg_chicken_karahi' }, // 1 bowl
  haleem: { table: 'foods', key: 'hg_chicken_haleem' }, // 1 bowl
  nihari: { table: 'recipes', key: 'hg_beef_nihari' }, // 1 bowl
  bread: { table: 'foods', key: 'usda_bread_white' }, // 1 slice
  oats: { table: 'foods', key: 'fndds_oatmeal' }, // 1 cup cooked
  salad: { table: 'foods', key: 'hg_kachumber' }, // 1 small bowl
  chaat: { table: 'foods', key: 'hg_fruit_chaat' }, // 1 bowl
  sabzi: { table: 'foods', key: 'pk_lab_mix_vegetable' }, // 100 g
  samosa: { table: 'foods', key: 'hg_aloo_samosa' }, // 1 samosa (90 g)
  pakora: { table: 'foods', key: 'hg_aloo_pakora' }, // 5 pieces (100 g)
  lassi: { table: 'foods', key: 'hg_sweet_lassi' }, // 1 glass (265 g)
};

/** A database row as the coach shows and logs it (one portion or serving). */
export interface FoodPortion {
  readonly table: 'foods' | 'recipes';
  readonly id: number;
  readonly key: string;
  readonly name: string;
  readonly urduName: string | null;
  readonly portion: string;
  readonly kcal: number;
  readonly proteinG: number | null;
  readonly sugarFlag: 'Y' | 'N' | null;
}
