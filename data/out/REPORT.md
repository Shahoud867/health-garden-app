# Food data build report

Foods kept: **3268**. Recipes: **795**. Rejected or merged rows: 420.

## Foods by source tier

- lab_analysis_pk: 30
- government_database: 1041
- national_databank: 816
- computed_from_recipe: 250
- product_label: 1131

## Foods by kind

- beverage: 146
- bread: 51
- condiment: 119
- dish: 850
- packaged: 1091
- raw: 599
- snack: 92
- sweet: 320

## Why rows were rejected or merged

- 147 x energy N vs macros N kcal
- 130 x INDB fat N g/N g is not credible for this dish (limit N g): 
- 117 x same food as a better or reviewed row (kept as a cross-check and an alias)
- 13 x protein+carbs+fat = N g per N g
- 5 x kcal_Ng out of range: N
- 5 x sugar N > carbs N
- 2 x portion_grams out of range: N
- 1 x protein_Ng out of range: N

## Recipe method checked against laboratory values (kcal per 100 g)

| Dish | Laboratory | Computed | Error |
|---|---|---|---|
| Chicken biryani | 160 | 169 | +5% |
| Chicken karahi | 241 | 202 | -16% |
| Mutton karahi | 242 | 292 | +20% |
| Beef nihari | 172 | 135 | -22% |
| Haleem | 128 | 97 | -24% |
| Aloo gosht | 199 | 177 | -11% |
| Beef pulao (pulao gosht) | 181 | 181 | -0% |
| Daal mash | 272 | 245 | -10% |
| Chanay (chickpea curry) | 183 | 162 | -11% |
| Kadhi pakora | 177 | 123 | -31% |
| Beef korma | 194 | 255 | +31% |
| Palak (spinach curry) | 167 | 163 | -3% |

Mean absolute error: 15.4% (largest 31%).

## Coverage of the previous dataset

777 of 1001 non-packaged food names from the previous dataset (pipeline/baseline_names.txt) have a counterpart (by name tokens). Names without one are listed in coverage_missing.txt.

## Source notes

- fct 43 Sunflower seed: energy flagged as a misprint
- fct 131 Cheese (paneer): energy flagged as a misprint
- indb ASC031 Club sandwich: not halal or alcoholic
- indb ASC035 Salami sandwich: not halal or alcoholic
- indb ASC045 Classic club sandwich: not halal or alcoholic
- indb ASC056 Boiled egg (Ubla anda): INDB counts the boiling water, which is poured away, as part of the food
- indb ASC062 Stuffed egg omelette/omlet: not halal or alcoholic
- indb ASC319 Triffle pudding: not halal or alcoholic
- indb BFP058 Spanish omelette/omlet: not halal or alcoholic
- indb BFP072 Green pea soup (Matar ka soup): not halal or alcoholic
- indb BFP124 Bacon and mushroom pancake: not halal or alcoholic
- indb BFP289 Potato nests: not halal or alcoholic
- indb BFP308 Frozen frosty fruit salad (Phalon ka salaad): not halal or alcoholic
- indb BFP373 Pavlova: not halal or alcoholic
- indb BFP472 Danish luncheon sandwich: not halal or alcoholic
- indb OSR128 Ham and Bean soup: not halal or alcoholic
- indb OSR131 Baked potato soup: not halal or alcoholic
- Open Food Facts: 715 products skipped (no name, not food, or incomplete label)
- Alias target not in the final data: indb_asc352
- Alias target not in the final data: fndds_coffee_black
