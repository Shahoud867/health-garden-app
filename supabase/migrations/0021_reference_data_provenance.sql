-- 0021: provenance and per-100 g columns for foods and recipes (phase 4).
--
-- The rebuilt food data (data/pipeline, report in data/out/REPORT.md) says
-- for every row where its numbers came from, under which licence and how
-- far to trust them. Old rows cannot be deleted: food_logs.food_id
-- references foods(id). They are retired instead (is_active = FALSE), and
-- logs keep their own calorie snapshot, so history is unchanged.
--
-- Rows are matched by source_key, a stable key from the pipeline (for
-- example usda_mango or off_8964000090596), so reloading the data updates
-- rows in place instead of duplicating them.

ALTER TABLE foods
  ADD COLUMN source_key VARCHAR(80) UNIQUE,
  ADD COLUMN aliases TEXT,
  ADD COLUMN category VARCHAR(40),
  ADD COLUMN kind VARCHAR(20) CHECK (kind IN ('raw', 'dish', 'bread', 'sweet', 'snack', 'beverage', 'packaged', 'condiment')),
  ADD COLUMN brand VARCHAR(120),
  ADD COLUMN kcal_100g DECIMAL(6, 1) CHECK (kcal_100g >= 0 AND kcal_100g <= 902),
  ADD COLUMN protein_100g DECIMAL(5, 2),
  ADD COLUMN carbs_100g DECIMAL(5, 2),
  ADD COLUMN fat_100g DECIMAL(5, 2),
  ADD COLUMN fibre_g DECIMAL(6, 2),
  ADD COLUMN sugar_g DECIMAL(6, 2),
  ADD COLUMN sodium_mg DECIMAL(8, 1),
  ADD COLUMN source_tier VARCHAR(30) CHECK (
    source_tier IN ('lab_analysis_pk', 'government_database', 'national_databank', 'computed_from_recipe', 'product_label')
  ),
  ADD COLUMN licence VARCHAR(150),
  ADD COLUMN confidence VARCHAR(10) CHECK (confidence IN ('high', 'medium', 'low')),
  ADD COLUMN notes TEXT,
  ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE;

-- source_2 now holds the exact reference (an FDC id, a table row, a product URL);
-- USDA household portions ("1 piece/slice, any size") outgrow 50 characters.
ALTER TABLE foods ALTER COLUMN source_2 TYPE TEXT;
ALTER TABLE foods ALTER COLUMN portion_unit TYPE VARCHAR(120);
CREATE INDEX idx_foods_active ON foods (is_active);

ALTER TABLE recipes
  ADD COLUMN source_key VARCHAR(80) UNIQUE,
  ADD COLUMN serving_label VARCHAR(80),
  ADD COLUMN serving_grams DECIMAL(6, 1),
  ADD COLUMN licence VARCHAR(150),
  ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE,
  -- Planner attributes (phase 6), computed by data/pipeline/hgdata/recipe_attrs.py.
  -- allergens and diet are NULL when the ingredients are not known: the
  -- planner reads NULL as "unknown", never as "safe".
  ADD COLUMN fibre_g DECIMAL(6, 1),
  ADD COLUMN sodium_mg DECIMAL(7, 0),
  ADD COLUMN meal_slots TEXT[] CHECK (meal_slots <@ ARRAY['breakfast', 'lunch', 'dinner', 'snack']::TEXT[]),
  ADD COLUMN dish_role VARCHAR(10)
    CHECK (dish_role IN ('main', 'complete', 'staple', 'side', 'snack', 'sweet', 'drink')),
  ADD COLUMN allergens TEXT[] CHECK (allergens <@ ARRAY[
    'milk', 'egg', 'fish', 'shellfish', 'peanut', 'tree_nut', 'wheat', 'soy', 'sesame', 'mustard']::TEXT[]),
  ADD COLUMN diet VARCHAR(12) CHECK (diet IN ('vegetarian', 'eggetarian', 'non_veg')),
  ADD COLUMN cook_minutes SMALLINT CHECK (cook_minutes BETWEEN 1 AND 720),
  ADD COLUMN cost_basis TEXT,
  ADD COLUMN shopping_items JSONB,
  ADD COLUMN cuisine VARCHAR(14) CHECK (cuisine IN ('pk', 'south_asian', 'south_indian', 'other'));

-- Steps are optional: databank recipes publish ingredients and nutrition but
-- no method, and a method is never copied from someone else's recipe.
ALTER TABLE recipes ALTER COLUMN steps DROP NOT NULL;
ALTER TABLE recipes ALTER COLUMN source_recipe TYPE TEXT;
CREATE INDEX idx_recipes_active ON recipes (is_active);

-- Same function as 0013, plus: only active recipes are offered.
CREATE OR REPLACE FUNCTION candidate_recipes_for_user(p_user_id UUID, p_limit INT DEFAULT 40)
RETURNS TABLE (
  id BIGINT,
  recipe_name VARCHAR,
  urdu_name VARCHAR,
  calories_per_serving INT,
  protein_g DECIMAL,
  cost_pkr_per_serving INT
) AS $$
DECLARE
  u RECORD;
BEGIN
  SELECT * INTO u FROM users WHERE users.id = p_user_id;

  RETURN QUERY
  SELECT r.id, r.recipe_name, r.urdu_name, r.calories_per_serving, r.protein_g, r.cost_pkr_per_serving
  FROM recipes r
  WHERE
    r.is_active
    AND (u.conditions IS NULL OR NOT EXISTS (
       SELECT 1 FROM unnest(string_to_array(u.conditions, ',')) c
       WHERE r.condition_tags IS NOT NULL
         AND r.condition_tags LIKE '%unsafe_' || trim(c) || '%'
    ))
    AND (u.conditions IS NULL OR u.conditions NOT LIKE '%diabetes%' OR r.sugar_flag = 'N')
    AND (
      u.daily_food_budget_pkr IS NULL
      OR r.cost_pkr_per_serving IS NULL
      OR r.cost_pkr_per_serving <= u.daily_food_budget_pkr / GREATEST(u.meals_per_day, 1)
    )
    AND (u.food_allergies IS NULL OR NOT EXISTS (
       SELECT 1 FROM unnest(string_to_array(u.food_allergies, ',')) a
       WHERE r.ingredients ILIKE '%' || trim(a) || '%'
    ))
    AND (u.disliked_food_tags IS NULL OR NOT EXISTS (
       SELECT 1 FROM unnest(string_to_array(u.disliked_food_tags, ',')) d
       WHERE r.recipe_name ILIKE '%' || trim(d) || '%'
    ))
  ORDER BY
    abs(r.calories_per_serving - COALESCE(u.daily_calorie_target, 2000) / GREATEST(u.meals_per_day, 1)),
    random()
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE EXECUTE ON FUNCTION candidate_recipes_for_user(UUID, INT) FROM PUBLIC, anon, authenticated;
