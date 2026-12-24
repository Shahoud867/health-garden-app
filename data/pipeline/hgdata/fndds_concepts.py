"""International, fast-food, breakfast, dessert, snack and drink items eaten in
Pakistan, taken from USDA FNDDS 2021-2023 (public domain).

FNDDS values come from USDA recipe models of US versions of these foods, so
they are used only for foods that are made the same way in Pakistan. South
Asian dishes are never taken from here: they come from Pakistani laboratory
data, the Pakistan FCT or INDB, which reflect local recipes.

Line format: key|English|Urdu|category|pattern|portion
  pattern "=Text" matches one FNDDS description exactly (case-insensitive);
  otherwise it is a regex and the shortest matching description wins.
  portion "auto" uses USDA's first measured household portion, "usda:text"
  the first USDA portion containing text, "label=grams" a fixed portion.
"""

from __future__ import annotations

CONCEPTS = r"""
# --- burgers, sandwiches, wraps
cheeseburger|Cheeseburger|چیز برگر|fast_food|=Cheeseburger, NFS|auto
hamburger|Beef burger (hamburger)|بیف برگر|fast_food|=Hamburger, NFS|auto
chicken_burger_fried|Fried chicken fillet burger (zinger style)|زنگر برگر|fast_food|=Chicken fillet sandwich, fried, on white bun|auto
chicken_burger|Chicken fillet burger|چکن برگر|fast_food|=Chicken fillet sandwich, NFS|auto
club_sandwich|Club sandwich|کلب سینڈوچ|fast_food|=Club sandwich on white|auto
club_sub|Sub sandwich (restaurant)|سب سینڈوچ|fast_food|=Club sandwich or sub, restaurant|auto
grilled_cheese|Grilled cheese sandwich|گرلڈ چیز سینڈوچ|fast_food|=Grilled cheese sandwich, NFS|auto
wrap_sandwich|Sandwich wrap|ریپ|fast_food|=Sandwich wrap, NFS|auto
fish_wrap|Fish wrap|فش ریپ|fast_food|=Fish wrap sandwich|auto
gyro|Gyro / shawarma-style sandwich|شوارما|fast_food|=Gyro sandwich|auto
falafel|Falafel|فلافل|international|=Falafel|auto
falafel_sandwich|Falafel sandwich|فلافل سینڈوچ|international|=Falafel sandwich|auto
hot_dog_beef|Beef hot dog|بیف ہاٹ ڈاگ|fast_food|=Hot dog, beef|auto
pb_jelly|Peanut butter and jam sandwich|پینٹ بٹر جیم سینڈوچ|breakfast|=Peanut butter and jelly sandwich, NFS|auto
egg_salad_sandwich|Egg salad sandwich|انڈا سینڈوچ|fast_food|=Egg salad sandwich on white|auto
tuna_wrap|Tuna salad wrap|ٹونا ریپ|fast_food|=Tuna salad sandwich wrap|auto
# --- fried chicken, sides
chicken_nuggets|Chicken nuggets|چکن نگٹس|fast_food|=Chicken nuggets, from fast food|auto
chicken_wing_fried|Fried chicken wing (coated, fast food)|فرائیڈ چکن ونگ|fast_food|=Chicken wing, fried, coated, from fast food|auto
french_fries|French fries (fast food)|فرنچ فرائز|fast_food|=Potato, french fries, fast food|auto
french_fries_home|French fries|فرنچ فرائز|fast_food|=Potato, french fries, NFS|auto
onion_rings|Onion rings, fried|آنین رنگز|fast_food|=Fried onion rings|auto
garlic_bread|Garlic bread|گارلک بریڈ|bakery|=Garlic bread, NFS|auto
coleslaw|Coleslaw|کول سلا|salads|=Coleslaw|auto
potato_salad|Potato salad with mayonnaise|آلو کا سلاد|salads|=Potato salad, made with mayonnaise|auto
# --- pizza, pasta
pizza_cheese|Cheese pizza (thin crust)|چیز پیزا|fast_food|=Pizza, cheese, from frozen, thin crust|auto
pizza_cheese_thick|Cheese pizza (thick crust)|چیز پیزا (موٹی)|fast_food|=Pizza, cheese, from frozen, thick crust|auto
pizza_meat|Meat pizza (thin crust)|میٹ پیزا|fast_food|=Pizza with extra meat, thin crust|auto
pizza_meat_thick|Meat pizza (thick crust)|میٹ پیزا (موٹی)|fast_food|=Pizza with extra meat, thick crust|auto
lasagna_meat|Beef lasagna|لزانیا|international|=Lasagna with meat|auto
lasagna_veg|Vegetable lasagna|سبزی لزانیا|international|=Lasagna, meatless|auto
mac_cheese|Macaroni and cheese|میک اینڈ چیز|international|=Macaroni or noodles with cheese|auto
chicken_parmigiana|Chicken parmesan|چکن پارمیزان|international|=Chicken or turkey parmigiana|auto
alfredo_chicken|Alfredo sauce with chicken|الفریڈو ساس چکن|international|=Alfredo sauce with poultry|auto
# --- Chinese, Thai, Japanese, Korean, Middle Eastern, Mexican
fried_rice|Egg fried rice|ایگ فرائیڈ رائس|international|=Rice, fried, meatless|auto
chow_mein_noodles|Chow mein noodles (fried)|چاؤمین نوڈلز|international|=Noodles, chow mein|auto
kung_pao_shrimp|Kung pao prawns|کنگ پاؤ جھینگے|international|=Kung Pao shrimp|auto
kung_pao_beef|Kung pao beef|کنگ پاؤ بیف|international|=Kung Pao beef|auto
sweet_sour_chicken|Sweet and sour chicken|سویٹ اینڈ ساور چکن|international|=Sweet and sour chicken or turkey|usda:1 cup
general_tso|General Tso chicken|جنرل تسو چکن|international|=General Tso chicken|auto
beef_broccoli|Beef with broccoli|بیف بروکلی|international|=Beef and broccoli|auto
egg_roll_veg|Vegetable spring roll|ویجیٹیبل اسپرنگ رول|international|=Egg roll, meatless|auto
egg_roll_shrimp|Prawn spring roll|جھینگا اسپرنگ رول|international|=Egg roll, with shrimp|auto
wonton_soup|Wonton soup|وونٹن سوپ|soups|=Soup, wonton|auto
hot_sour_soup|Hot and sour soup|ہاٹ اینڈ ساور سوپ|soups|=Soup, hot and sour|auto
sushi|Sushi|سوشی|international|=Sushi, NFS|auto
sushi_tuna|Tuna sushi roll|ٹونا سوشی|international|=Sushi roll tuna|auto
ramen|Ramen bowl|رامن|international|=Ramen bowl, NFS|auto
ramen_beef|Ramen bowl with beef|بیف رامن|international|=Ramen bowl with beef|auto
bibimbap|Bibimbap|بی بمباپ|international|=Bibimbap, Korean|auto
pad_thai|Pad thai|پیڈ تھائی|international|=Pad Thai, NFS|auto
hummus|Hummus|حمص|international|=Hummus, plain|auto
tabbouleh|Tabbouleh|تبولہ|salads|=Tabbouleh|auto
quesadilla_chicken|Chicken quesadilla|چکن کیساڈیا|international|=Quesadilla, chicken|auto
burrito|Burrito|بریٹو|international|=Burrito, NFS|auto
taco|Taco|ٹاکو|international|=Taco, NFS|auto
taco_fish|Fish taco|فش ٹاکو|international|=Taco, fish|auto
nachos|Nachos with cheese|ناچوز|snacks|=Nachos, NFS|auto
nachos_chicken|Chicken nachos|چکن ناچوز|snacks|=Nachos, chicken|auto
paella|Paella|پائیلا|international|=Paella, NFS|auto
# --- grilled and fried proteins
chicken_breast_grilled|Grilled chicken breast (skin not eaten)|گرلڈ چکن بریسٹ|international|=Chicken breast, grilled without sauce, skin not eaten|auto
beef_steak_tenderloin|Beef tenderloin steak|بیف اسٹیک|international|=Beef, steak, tenderloin|auto
steak_teriyaki|Teriyaki steak|ٹیریاکی اسٹیک|international|=Steak teriyaki|auto
fish_cod_fried|Fried fish (cod, battered)|فرائیڈ فش|international|=Fish, cod, fried|auto
fish_salmon_grilled|Grilled salmon|گرلڈ سالمن|international|=Fish, salmon, grilled|auto
fish_bass_grilled|Grilled sea bass|گرلڈ سی باس|international|=Fish, bass, grilled|auto
shrimp_fried|Fried prawns|فرائیڈ جھینگے|international|=Shrimp, fried|auto
shrimp_scampi|Prawn scampi|جھینگا اسکیمپی|international|=Shrimp scampi|auto
calamari_fried|Fried calamari|فرائیڈ کیلاماری|international|=Calamari, fried|auto
beef_stroganoff|Beef stroganoff|بیف اسٹروگانوف|international|=Beef stroganoff|auto
chicken_pot_pie|Chicken pot pie|چکن پاٹ پائی|international|=Pot pie, chicken|auto
# --- salads
greek_salad|Greek salad (no dressing)|یونانی سلاد|salads|=Greek Salad, no dressing|auto
tuna_salad|Tuna salad with egg|ٹونا سلاد|salads|=Tuna salad with egg|auto
caesar_dressing|Caesar dressing|سیزر ڈریسنگ|condiments|=Caesar dressing|auto
# --- breakfast
pancakes|Pancakes, plain|پین کیک|breakfast|=Pancakes, plain|auto
waffle|Waffle, plain|وافل|breakfast|=Waffle, plain|auto
french_toast|French toast|فرنچ ٹوسٹ|breakfast|=French toast, NFS|auto
omelette_oil|Omelette / scrambled egg (cooked in oil)|آملیٹ|breakfast|=Egg omelet or scrambled egg, made with oil|auto
omelette_nofat|Omelette / scrambled egg (no added fat)|آملیٹ (بغیر تیل)|breakfast|=Egg omelet or scrambled egg, no added fat|auto
egg_fried_oil|Fried egg (in oil)|فرائی انڈا|breakfast|=Egg, whole, fried with oil|auto
egg_boiled|Boiled egg|ابلا انڈا|breakfast|=Egg, whole, boiled or poached|auto
oatmeal|Oatmeal (prepared)|دلیہ|breakfast|=Oatmeal, NFS|auto
bagel|Bagel|بیگل|bakery|=Bagel|auto
croissant|Croissant|کروسان|bakery|=Croissant|auto
crepe|Crepe, plain|کریپ|breakfast|=Crepe, plain|auto
doughnut|Doughnut|ڈونٹ|sweets|=Doughnut, NFS|auto
# --- desserts
cheesecake|Cheesecake|چیز کیک|sweets|=Cheesecake, plain|auto
cake_chocolate_flourless|Flourless chocolate cake|چاکلیٹ کیک (بغیر میدہ)|sweets|=Cake, chocolate, flourless|auto
cake_red_velvet|Red velvet cake|ریڈ ویلویٹ کیک|sweets|=Cake or cupcake, red velvet|auto
cake_tres_leches|Tres leches cake|ترے لیچس کیک|sweets|=Cake, tres leche|auto
cake_fruit|Fruit cake|فروٹ کیک|sweets|=Cake, fruit cake|auto
cookie_choc_chip|Chocolate chip cookie|چاکلیٹ چپ کوکی|sweets|=Cookie, chocolate chip|auto
cookie_macaroon|Coconut macaroon|کوکونٹ میکرون|sweets|=Cookie, macaroon|auto
pie_apple|Apple pie|ایپل پائی|sweets|=Pie, apple|auto
ice_cream_vanilla|Vanilla ice cream|ونیلا آئس کریم|sweets|=Ice cream, vanilla|auto
ice_cream_chocolate|Chocolate ice cream|چاکلیٹ آئس کریم|sweets|=Ice cream, chocolate|auto
frozen_yogurt|Frozen yogurt|فروزن یوگرٹ|sweets|=Frozen yogurt, NFS|auto
flan|Caramel custard (flan)|کیریمل کسٹرڈ|sweets|=Flan|auto
custard|Custard|کسٹرڈ|sweets|=Custard|auto
tiramisu|Tiramisu|تیرامیسو|sweets|=Tiramisu|auto
creme_brulee|Creme brulee|کریم برولے|sweets|=Creme brulee|100 g=100
baklava|Baklava|بقلاوہ|sweets|=Baklava|auto
churros|Churros|چُروز|sweets|=Churros|auto
# --- drinks
cola|Cola soft drink|کولا|beverages|=Soft drink, cola|auto
cola_diet|Diet cola|ڈائٹ کولا|beverages|=Soft drink, cola, diet|auto
soda_fruit|Fruit-flavoured soft drink|فلیورڈ سافٹ ڈرنک|beverages|=Soft drink, fruit flavored, caffeine free|auto
energy_drink|Energy drink|انرجی ڈرنک|beverages|=Energy Drink|auto
sports_drink|Sports drink|اسپورٹس ڈرنک|beverages|=Sports drink, NFS|auto
coffee_black|Black coffee|بلیک کافی|beverages|=Coffee, brewed|auto
latte|Cafe latte|لاٹے|beverages|=Coffee, Latte|auto
cappuccino|Cappuccino|کیپوچینو|beverages|=Coffee, Cappuccino|auto
hot_chocolate|Hot chocolate|ہاٹ چاکلیٹ|beverages|=Hot chocolate / cocoa, NFS|auto
milkshake_choc|Chocolate milkshake|چاکلیٹ ملک شیک|beverages|=Milk shake, fast food, chocolate|auto
lemonade|Lemonade|لیمونیڈ|beverages|=Lemonade, fruit juice drink|auto
coconut_water|Coconut water|ناریل پانی|beverages|=Coconut water, unsweetened|auto
apple_juice|Apple juice (100%)|سیب کا جوس|beverages|=Apple juice, 100%|auto
herbal_tea|Herbal tea|قہوہ (ہربل)|beverages|=Tea, hot, herbal|auto
# --- snacks
potato_chips|Potato chips (crisps)|چپس|snacks|=Potato chips, plain|auto
tortilla_chips|Tortilla chips|ٹارٹیلا چپس|snacks|=Tortilla chips, plain|auto
popcorn|Popcorn|پاپ کارن|snacks|=Popcorn, NFS|auto
pretzels|Pretzels|پریٹزل|snacks|=Pretzels, hard, NFS|auto
crackers_saltine|Saltine crackers|نمکین بسکٹ|snacks|=Crackers, saltine|auto
granola_bar|Granola bar|گرینولا بار|snacks|=Cereal or Granola bar, NFS|auto
pita_chips|Pita chips|پیٹا چپس|snacks|=Pita chips|auto
edamame|Edamame|ایڈامامے|snacks|=Edamame, cooked|auto
# --- added for coverage of the previous dataset
soup_lentil|Lentil soup|دال کا سوپ|soups|=Soup, lentil|auto
soup_tomato|Tomato soup|ٹماٹر کا سوپ|soups|=Soup, tomato|auto
soup_minestrone|Minestrone soup|منسٹرونی سوپ|soups|=Soup, minestrone|auto
soup_miso|Miso soup|میسو سوپ|soups|=Soup, miso or tofu|auto
caesar_salad|Caesar salad (no dressing)|سیزر سلاد|salads|=Caesar salad, with romaine, no dressing|auto
garden_salad|Garden salad (no dressing)|سبز سلاد|salads|=Lettuce, salad with assorted vegetables including tomatoes and/or carrots, no dressing|auto
mixed_greens|Mixed salad greens|سلاد پتے|salads|=Mixed salad greens, raw|auto
chicken_fried_rice|Chicken fried rice|چکن فرائیڈ رائس|international|=Rice, fried, with chicken|auto
chow_mein_veg|Vegetable chow mein with noodles|ویجیٹیبل چاؤمین|international|=Chow mein or chop suey, meatless, with noodles|auto
pasta_tomato_rest|Pasta in tomato sauce (restaurant)|ٹماٹر ساس پاستا|international|=Pasta with tomato-based sauce, restaurant|auto
pasta_tomato_home|Pasta in tomato sauce (home)|ٹماٹر ساس پاستا (گھر)|international|=Pasta with tomato-based sauce, home recipe|auto
pasta_cream_rest|Pasta in cream sauce (alfredo-style, restaurant)|وائٹ ساس پاستا|international|=Pasta with cream sauce, restaurant|auto
pasta_cream_home|Pasta in cream sauce (home)|وائٹ ساس پاستا (گھر)|international|=Pasta with cream sauce, home recipe|auto
smoothie_fruit|Fruit smoothie|فروٹ اسموتھی|beverages|=Fruit smoothie, NFS|auto
protein_shake|Protein shake, ready to drink|پروٹین شیک|beverages|=Nutritional drink or shake, ready-to-drink, NFS|auto
eggs_benedict|Eggs Benedict|ایگز بینیڈکٹ|breakfast|=Egg, Benedict|auto
corn_dog|Corn dog (beef)|کارن ڈاگ|fast_food|=Corn dog|auto
burrito_bean|Bean burrito|بین بریٹو|international|=Burrito, with beans, cheese|auto
taco_chicken|Chicken taco|چکن ٹاکو|international|=Taco, flour tortilla, chicken, cheese|auto
dumpling_veg|Vegetable dumplings (momos)|ویجیٹیبل ڈمپلنگ|international|=Dumpling, no meat|auto
guacamole|Guacamole|گواکامولے|condiments|=Guacamole, NFS|auto
bbq_sauce|Barbecue sauce|باربی کیو ساس|condiments|=Barbecue sauce|auto
ranch|Ranch dressing|رینچ ڈریسنگ|condiments|=Ranch dressing|auto
pesto|Pesto sauce|پیسٹو ساس|condiments|=Pesto sauce|auto
tzatziki|Tzatziki (yogurt dip)|زازیکی|condiments|=Tzatziki dip|auto
espresso|Espresso|ایسپریسو|beverages|=Coffee, espresso|auto
iced_latte|Iced latte|آئسڈ لاٹے|beverages|=Coffee, Iced Latte|auto
gelatin_dessert|Jelly (gelatin dessert)|جیلی|sweets|=Gelatin dessert|auto
sorbet|Sorbet|سوربے|sweets|=Sorbet|auto
white_chocolate|White chocolate|وائٹ چاکلیٹ|sweets|=White chocolate candy|auto
rice_cake|Rice cake|رائس کیک|snacks|=Rice cake|auto
trail_mix|Trail mix (nuts and dried fruit)|ٹریل مکس|snacks|=Trail mix, NFS|auto
popcorn_butter|Butter popcorn (microwave)|بٹر پاپ کارن|snacks|=Popcorn, microwave, butter flavored|auto
popcorn_air|Air-popped popcorn|پاپ کارن (بغیر تیل)|snacks|=Popcorn, air-popped, no butter added|auto
meatloaf_beef|Beef meatloaf|بیف میٹ لوف|international|=Meat loaf made with beef|auto
quiche|Quiche with chicken or fish|کیش|international|=Quiche with meat, poultry or fish|auto
chicken_wrap_fried|Crispy chicken wrap (fast food)|کرسپی چکن ریپ|fast_food|=Chicken fillet wrap sandwich, fried, from fast food|auto
chicken_wrap_grilled|Grilled chicken wrap (fast food)|گرلڈ چکن ریپ|fast_food|=Chicken fillet wrap sandwich, grilled, from fast food|auto
# ===== 2026-12-24 expansion (owner asked for full coverage). Each line resolved and reviewed with tools/resolve.py =====
# --- 2026-12-24 expansion: pizza
pizza_cheese_medium|Cheese pizza, restaurant, regular crust|چیز پیزا|fast_food|=Pizza, cheese, from restaurant or fast food, medium crust|auto
pizza_veg_thin|Vegetable pizza, thin crust|ویجیٹیبل پیزا|fast_food|=Pizza, cheese, with vegetables, from restaurant or fast food, thin crust|auto
pizza_veg_medium|Vegetable pizza, regular crust|ویجیٹیبل پیزا (ریگولر)|fast_food|=Pizza, cheese, with vegetables, from restaurant or fast food, medium crust|auto
pizza_veg_thick|Vegetable pizza, pan crust|ویجیٹیبل پین پیزا|fast_food|=Pizza, cheese, with vegetables, from restaurant or fast food, thick crust|auto
pizza_meat_veg_thin|Chicken/beef and vegetable pizza, thin crust|چکن ویجی پیزا (تھن)|fast_food|=Pizza with meat and vegetables, from restaurant or fast food, thin crust|auto
pizza_meat_veg_medium|Chicken/beef and vegetable pizza, regular crust (fajita/tikka style)|چکن فاجیتا پیزا|fast_food|=Pizza with meat and vegetables, from restaurant or fast food, medium crust|auto
pizza_meat_veg_thick|Chicken/beef and vegetable pizza, pan crust|چکن پین پیزا|fast_food|=Pizza with meat and vegetables, from restaurant or fast food, thick crust|auto
pizza_extra_cheese|Extra cheese pizza, thick crust|ایکسٹرا چیز پیزا|fast_food|=Pizza, extra cheese, thick crust|auto
pizza_stuffed_crust|Cheese pizza, stuffed crust|اسٹفڈ کرسٹ پیزا|fast_food|=Pizza, cheese, stuffed crust|auto
pizza_rolls|Pizza rolls / pizza pockets|پیزا رولز|fast_food|=Pizza rolls|auto
calzone|Calzone with chicken or beef|کالزون|fast_food|^Calzone, with meat|1 small calzone=217
# --- pasta and noodles
lasagna_chicken|Chicken lasagna|چکن لزانیا|international|=Lasagna with chicken or turkey|auto
pasta_cream_chicken|Chicken pasta in white sauce (restaurant)|چکن وائٹ ساس پاستا|international|=Pasta with cream sauce and poultry, restaurant|auto
pasta_tomato_chicken|Chicken pasta in red sauce (restaurant)|چکن ریڈ ساس پاستا|international|=Pasta with tomato-based sauce and poultry, restaurant|auto
pasta_tomato_beef|Pasta bolognese (beef, restaurant)|بولونیز پاستا|international|=Pasta with tomato-based sauce and meat, restaurant|auto
pasta_cream_seafood|Seafood pasta in cream sauce|سی فوڈ پاستا|international|=Pasta with cream sauce and seafood, restaurant|auto
pasta_veg|Pasta with vegetables, no sauce|سبزی والا پاستا|international|=Pasta with vegetables, no sauce or dressing|auto
pasta_salad_chicken|Macaroni salad with chicken|چکن میکرونی سلاد|salads|=Macaroni or pasta salad with chicken|auto
pasta_salad_mayo|Macaroni salad with mayonnaise|میکرونی سلاد|salads|=Macaroni or pasta salad, made with mayonnaise|auto
mac_cheese_restaurant|Macaroni and cheese (restaurant)|میک اینڈ چیز|international|=Macaroni or noodles with cheese, from restaurant|auto
lo_mein_chicken|Chicken lo mein / chicken chow mein|چکن چاؤمین|international|=Lo mein, with chicken|auto
lo_mein_beef|Beef lo mein|بیف چاؤمین|international|=Lo mein, with beef|auto
lo_mein_shrimp|Prawn lo mein|جھینگا چاؤمین|international|=Lo mein, with shrimp|auto
ramen_chicken|Ramen noodle bowl with chicken|انسٹنٹ نوڈلز|international|=Ramen bowl with chicken|auto
# --- Chinese restaurant (Pakistani-Chinese menus)
fried_rice_beef|Beef fried rice|بیف فرائیڈ رائس|international|^Rice, fried, with beef|auto
fried_rice_shrimp|Prawn fried rice|جھینگا فرائیڈ رائس|international|^Rice, fried, with shrimp|auto
fried_rice_plain|Fried rice (plain/egg)|ایگ فرائیڈ رائس|international|=Rice, fried, NFS|auto
orange_chicken|Orange chicken|اورنج چکن|international|^Orange chicken|auto
sesame_chicken|Sesame chicken|سیسمی چکن|international|^Sesame chicken|1 cup=140
chicken_teriyaki|Chicken teriyaki|چکن ٹیریاکی|international|=Chicken or turkey with teriyaki|auto
shrimp_veg_chinese|Prawns in lobster/garlic sauce, Chinese style|جھینگا چائنیز|international|=Shrimp with lobster sauce|auto
egg_foo_young|Egg foo young|ایگ فو ینگ|international|^Egg foo yung|auto
wonton_fried|Fried wontons / dumplings|فرائیڈ ونٹن|international|=Wonton, dumpling or pot sticker, fried|auto
dumpling_meat|Steamed chicken/meat dumplings (momos)|چکن ڈمپلنگ|international|=Wonton, dumpling or pot sticker, steamed|auto
soup_egg_drop|Egg drop soup (chicken corn soup style)|چکن کارن سوپ|soups|^Soup, egg drop|auto
# --- soups
soup_chicken_noodle|Chicken noodle soup|چکن نوڈل سوپ|soups|^Soup, chicken noodle$|auto
soup_cream_chicken|Cream of chicken soup|کریم آف چکن سوپ|soups|=Soup, cream of chicken|auto
soup_mushroom|Cream of mushroom soup|مشروم سوپ|soups|=Soup, cream of mushroom|auto
soup_vegetable|Vegetable soup|ویجیٹیبل سوپ|soups|=Soup, vegetable|auto
soup_chicken_veg|Chicken soup (yakhni style)|چکن ویجیٹیبل سوپ|soups|=Soup, chicken|auto
soup_pumpkin|Pumpkin soup|کدو کا سوپ|soups|^Soup, pumpkin|auto
soup_veg_meat|Vegetable soup with meat|کارن سوپ|soups|=Soup, vegetable, with meat|auto
soup_beef_veg|Beef soup|بیف ویجیٹیبل سوپ|soups|=Soup, beef|auto
# --- burgers, sandwiches, wraps
hamburger_ff|Hamburger (fast food)|برگر (فاسٹ فوڈ)|fast_food|^Hamburger, from fast food|auto
cheeseburger_ff|Cheeseburger (fast food)|چیز برگر (فاسٹ فوڈ)|fast_food|^Cheeseburger, from fast food, 1 medium patty$|auto
double_cheeseburger|Double cheeseburger|ڈبل چیز برگر|fast_food|^Double cheeseburger|auto
chicken_burger_grilled|Grilled chicken burger|گرلڈ چکن برگر|fast_food|^Chicken fillet sandwich, grilled, on white bun|auto
fish_burger|Fish burger (fast food)|فش برگر|fast_food|=Fish sandwich, fried, from fast food|auto
chicken_salad_sandwich|Chicken mayo sandwich|چکن مایو سینڈوچ|fast_food|=Chicken salad sandwich on white|auto
tuna_sandwich|Tuna sandwich|ٹونا سینڈوچ|fast_food|=Tuna salad sandwich on white|auto
cheese_sandwich|Cheese sandwich|چیز سینڈوچ|fast_food|=Cheese sandwich, cheddar cheese, on white bread|auto
egg_sandwich|Egg sandwich on croissant|انڈا سینڈوچ|breakfast|=Egg sandwich on croissant|auto
steak_sandwich|Steak sandwich|اسٹیک سینڈوچ|fast_food|^Steak sandwich|auto
veg_wrap|Vegetable wrap|چکن شوارما|fast_food|=Vegetable sandwich wrap|auto
egg_sandwich_white|Egg sandwich on white bread|ایگ چیز سینڈوچ|breakfast|=Egg sandwich on white bread|auto
# --- fried chicken and sides (generic fast food)
chicken_breast_ff|Fried chicken breast (fast food, coated)|فرائیڈ چکن بریسٹ (فاسٹ فوڈ)|fast_food|^Chicken breast, fried, coated, skin / coating eaten, from fast food|usda:1 breast
chicken_thigh_ff|Fried chicken thigh (fast food, coated)|فرائیڈ چکن تھائی (فاسٹ فوڈ)|fast_food|=Chicken thigh, fried, coated, skin / coating eaten, from fast food|auto
chicken_drumstick_ff|Fried chicken drumstick (fast food, coated)|فرائیڈ ڈرم اسٹک (فاسٹ فوڈ)|fast_food|^Chicken drumstick, fried, coated, skin / coating eaten, from fast food|auto
chicken_tenders|Chicken strips / tenders|چکن اسٹرپس|fast_food|^Chicken tenders or strips, breaded, from fast food|auto
chicken_wings_sauce|Grilled chicken wings with sauce (BBQ/hot)|ہاٹ ونگز|fast_food|=Chicken wing, grilled with sauce|auto
chicken_popcorn|Popcorn chicken|پاپ کارن چکن|fast_food|^Chicken nuggets, from restaurant|auto
potato_roasted|Roasted potato wedges|پوٹیٹو ویجز|fast_food|=Potato, roasted, NFS|auto
mashed_potato|Mashed potatoes|میشڈ پوٹیٹو|fast_food|^Potato, mashed, from restaurant|auto
hash_brown|Hash brown|ہیش براؤن|breakfast|^Potato, hash brown, from fast food|auto
cheese_fries|Loaded / cheese fries|لوڈڈ فرائز|fast_food|^Potato, french fries, with cheese$|auto
mozzarella_sticks|Mozzarella sticks|موزریلا اسٹکس|fast_food|=Mozzarella sticks, breaded, baked, or fried|auto
corn_cob_butter|Corn cooked with butter (butter corn cup)|مکھن والا بھٹہ|fast_food|=Corn, fresh, cooked with butter or margarine|auto
# --- grills, Middle Eastern, Turkish
shish_kebab|Beef shish kebab with vegetables|شیش کباب|international|=Beef shish kabob with vegetables, excluding potatoes|auto
chicken_kebab_skewer|Chicken shish kebab with vegetables|چکن شیش کباب|international|=Chicken or turkey shish kabob with vegetables, excluding potatoes|auto
baba_ghanoush|Baba ghanoush (eggplant dip)|بابا غنوش|international|=Eggplant dip|2 tbsp=30
stuffed_grape_leaves|Stuffed grape leaves with beef and rice (dolma)|دولمہ|international|=Stuffed grape leaves with beef and rice|auto
chicken_grilled_wings|Grilled chicken wings (no coating)|گرلڈ چکن ونگز|fast_food|=Chicken wing, grilled without sauce|auto
chicken_roasted_restaurant|Rotisserie chicken breast with skin|روسٹ چکن|international|=Chicken breast, rotisserie, skin eaten|usda:1 breast quarter
beef_steak_cooked|Beef steak, cooked|بیف اسٹیک|international|=Steak, NS as to type of meat, NS as to fat eaten|auto
# --- salads
chicken_salad|Chicken salad spread|چکن سلاد|salads|=Chicken salad spread|auto
fruit_salad|Fruit salad, fresh (no dressing)|فروٹ سلاد|salads|^Fruit salad, fresh or raw, excluding citrus fruits, no dressing|auto
fruit_salad_cream|Fruit salad with cream (fruit trifle style)|کریمی فروٹ سلاد|salads|=Fruit salad, excluding citrus fruits, with whipped cream|auto
coleslaw_mayo|Coleslaw (restaurant)|کول سلا|salads|=Coleslaw, fast food / restaurant|auto
egg_salad|Egg salad|انڈا سلاد|salads|^Egg salad, made with mayonnaise$|1/2 cup=110
russian_salad|Potato salad with egg (Russian salad type)|رشین سلاد|salads|^Potato salad with egg|auto
# --- breakfast and bakery
egg_muffin_sandwich|Egg sandwich on English muffin|انگلش مفن|bakery|=Egg sandwich on English muffin|auto
cinnamon_roll|Cinnamon roll, frosted|سنامن رول|bakery|=Roll, sweet, cinnamon bun, frosted|auto
danish|Danish pastry with fruit|ڈینش پیسٹری|bakery|=Danish pastry, with fruit|auto
muffin_blueberry|Fruit muffin (blueberry type)|بلیو بیری مفن|bakery|=Muffin, fruit|auto
muffin_chocolate|Chocolate (chip) muffin|چاکلیٹ مفن|bakery|^Muffin, chocolate chip$|auto
garlic_bread_cheese|Cheesy garlic bread|چیزی گارلک بریڈ|fast_food|=Garlic bread, with melted cheese, from fast food / restaurant|auto
bread_roll|Dinner roll / bread roll|بریڈ رول|bakery|^Roll, white, soft$|auto
puff_pastry_patty|Chicken patty (meat-filled puff pastry)|پف پیسٹری|bakery|=Pastry, meat / poultry-filled|1 patty=85
cereal_corn_puffs|Corn puffs cereal|دودھ کارن فلیکس|breakfast|=Cereal, corn puffs|auto
choc_hazelnut_spread|Chocolate hazelnut spread (Nutella type)|نیوٹیلا|condiments|^Chocolate hazelnut spread$|1 tbsp=18.5
toast_white|White bread, toasted|ٹوسٹ|breakfast|^Bread, white, toasted$|auto
# --- cakes, pastries, desserts
cake_chocolate_icing|Chocolate cake with chocolate icing (bakery)|چاکلیٹ کیک|sweets|=Cake or cupcake, chocolate with chocolate icing, bakery|auto
cake_chocolate|Chocolate cake, no icing|چاکلیٹ کیک|sweets|=Cake or cupcake, chocolate, no icing|auto
cake_white_icing|Vanilla cake with icing (bakery)|ونیلا کیک|sweets|=Cake or cupcake, white with white icing, bakery|auto
cake_pound|Pound cake (plain tea cake)|پاؤنڈ کیک|sweets|^Cake, pound$|auto
cake_sponge|Sponge cake|اسپنج کیک|sweets|=Cake, sponge|auto
cake_carrot|Carrot cake|کیرٹ کیک|sweets|=Cake or cupcake, carrot|auto
cake_black_forest|Fresh cream cake (black forest / pineapple cream type)|بلیک فاریسٹ کیک|sweets|=Cake, cream|auto
cupcake|Cake, plain (type not specified)|کپ کیک|sweets|=Cake or cupcake, NFS|auto
brownie|Brownie with icing|براؤنی|sweets|=Cookie, brownie, with icing or filling|auto
eclair|Éclair / cream puff|ایکلیئر|sweets|^Cream puff, eclair, custard or cream filled, iced|auto
pastry_cream|Cream pastry (bakery)|کریم پیسٹری|sweets|^Cream puff, eclair, custard or cream filled, NS as to icing|auto
doughnut_glazed|Doughnut (yeast, glazed type)|گلیزڈ ڈونٹ|sweets|=Doughnut, yeast type|usda:1 doughnut
doughnut_chocolate|Chocolate-iced doughnut|چاکلیٹ ڈونٹ|sweets|=Doughnut, yeast type, with chocolate icing|usda:1 doughnut
doughnut_filled|Custard-filled doughnut|کریم ڈونٹ|sweets|=Doughnut, custard-filled, with icing|usda:1 doughnut
pie_lemon|Lemon tart / lemon meringue pie|لیمن ٹارٹ|sweets|^Pie, lemon meringue|auto
pie_chocolate|Chocolate cream pie|چاکلیٹ پائی|sweets|^Pie, chocolate cream|auto
mousse_chocolate|Mousse (chocolate)|چاکلیٹ موس|sweets|=Mousse|auto
pudding_chocolate|Chocolate pudding|چاکلیٹ پڈنگ|sweets|^Pudding, chocolate, NFS|auto
pudding_vanilla|Vanilla/custard pudding|ونیلا پڈنگ|sweets|=Pudding, flavors other than chocolate, NFS|auto
pudding_bread|Bread pudding|بریڈ پڈنگ|sweets|=Pudding, bread|auto
trifle|Trifle|ٹرائفل|sweets|^Trifle|auto
jelly_custard|Fruit jelly dessert|جیلی کسٹرڈ|sweets|=Gelatin dessert with fruit|auto
ice_cream_cone|Ice cream cone (cone with scoop)|کون آئس کریم|sweets|^Ice cream cone, NFS|auto
ice_cream_bar|Chocolate ice cream bar|چاکلیٹ آئس کریم بار|sweets|=Ice cream bar, chocolate|auto
ice_cream_sandwich|Ice cream sandwich|آئس کریم سینڈوچ|sweets|=Ice cream sandwich, vanilla|auto
ice_lolly|Ice lolly (popsicle)|برف کا گولا / لولی|sweets|=Popsicle|auto
sundae|Ice cream sundae|سنڈے|sweets|=Ice cream sundae, NFS|auto
milkshake_vanilla|Milkshake, vanilla/strawberry (fast food)|ونیلا شیک|beverages|=Milk shake, fast food, flavors other than chocolate|auto
milkshake_home|Fruit milkshake (home made)|فروٹ شیک|beverages|=Milk shake, home recipe, flavors other than chocolate|auto
# --- cookies, biscuits, candy
cookie_butter|Butter cookies|بٹر بسکٹ|sweets|^Cookie, butter or sugar$|auto
cookie_oatmeal|Oatmeal cookie|اوٹ میل کوکی|sweets|^Cookie, oatmeal$|auto
cookie_sandwich|Chocolate sandwich cookie (Oreo type)|سینڈوچ بسکٹ|sweets|^Cookie, chocolate sandwich$|auto
cookie_shortbread|Shortbread biscuit|شارٹ بریڈ|sweets|^Cookie, shortbread$|auto
cookie_wafer|Vanilla wafers|ویفر بسکٹ|sweets|^Cookie, vanilla wafer$|5 wafers=20
cookie_fig|Fig/fruit-filled biscuit|فگ بسکٹ|sweets|^Cookie, fruit-filled bar$|auto
graham_cracker|Digestive-type biscuit (graham)|ڈائجسٹو بسکٹ|sweets|^Graham crackers$|auto
candy_bar_nougat|Nougat with nuts (Snickers type)|سنکرز چاکلیٹ|sweets|=Candy, nougat with nuts|auto
candy_wafer_bar|Chocolate candy with crisped cereal/wafer (KitKat type)|کٹ کیٹ|sweets|=Chocolate candy with cereal|auto
candy_milk_chocolate_nuts|Milk chocolate with nuts|نٹس والی چاکلیٹ|sweets|=Chocolate candy with nuts|auto
candy_hard|Hard candy|ٹافی|sweets|=Candy, hard|auto
candy_toffee|Caramel toffee (chewy)|ٹافی (بٹر)|sweets|=Candy, caramel|auto
candy_gummy|Gummy sweets / jelly sweets|جیلی ٹافی|sweets|=Candy, gummy|auto
chewing_gum|Chewing gum|چیونگم|sweets|=Chewing gum|1 stick=3
lollipop|Lollipop|لالی پاپ|sweets|=Candy, lollipop|auto
# --- snacks
cheese_puffs|Cheese-flavoured corn snacks (Cheetos, Kurkure type)|چیز پفس|snacks|=Cheese flavored corn snacks|auto
corn_chips|Corn chips|کارن چپس|snacks|^Corn chips, plain|auto
potato_sticks|Potato sticks|آلو کی سٹکس|snacks|^Potato sticks|auto
nachos_cheese|Nachos with cheese|چیز ناچوز|snacks|=Nachos, cheese only|auto
crackers_cheese|Cheese crackers|چیز کریکرز|snacks|^Crackers, cheese$|auto
peanuts_salted|Salted peanuts|نمکین مونگ پھلی|snacks|^Peanuts, roasted, salted$|auto
sunflower_seeds_salted|Salted sunflower seeds|نمکین سورج مکھی بیج|snacks|^Sunflower seeds, NFS|auto
# --- drinks
coffee_sugar|Coffee with sugar|دودھ پتی کافی|beverages|=Coffee, pre-sweetened with sugar|auto
mocha|Café mocha|موکا|beverages|^Coffee, Cafe Mocha$|auto
iced_mocha|Iced mocha|فراپے|beverages|=Coffee, Iced Cafe Mocha|auto
iced_latte_flavored|Iced latte, flavoured|کولڈ کافی|beverages|=Coffee, Iced Latte, flavored|auto
iced_tea|Iced tea, sweetened|آئسڈ ٹی|beverages|=Tea, iced, brewed, black, pre-sweetened with sugar|auto
iced_green_tea|Iced green tea, sweetened|میٹھی سبز چائے|beverages|=Tea, iced, brewed, green, pre-sweetened with sugar|auto
soft_drink_fruit_caffeine|Fruit-flavoured soft drink with caffeine (Mountain Dew type)|میرنڈا|beverages|=Soft drink, fruit flavored, caffeine containing|auto
ginger_ale|Ginger ale|جنجر ایل|beverages|^Soft drink, ginger ale|auto
mixed_fruit_juice|Mixed fruit juice|مکس فروٹ جوس|beverages|^Fruit juice blend, 100% juice|auto
mango_nectar_fndds|Mango nectar|مینگو ڈرنک|beverages|=Mango nectar|auto
malted_milk|Malted milk (Horlicks / Ovaltine type)|ہارلکس|beverages|=Milk, malted|auto
paneer|Paneer (cottage cheese)|پنیر|dairy|=Cheese, paneer|auto
croissant_chocolate|Chocolate croissant|چاکلیٹ کروسان|bakery|=Croissant, chocolate|auto
croissant_cheese|Cheese croissant|چیز کروسان|bakery|=Croissant, cheese|auto
chocolate_milk_whole|Chocolate milk|چاکلیٹ دودھ|beverages|=Chocolate milk, whole|auto
hot_chocolate_cream|Hot chocolate with whipped cream|ہاٹ چاکلیٹ کریم|beverages|=Hot chocolate / cocoa, with whipped cream|auto
cotton_candy|Cotton candy (buddhi ke baal)|بڑھیا کے بال|sweets|=Candy, cotton|auto
popcorn_caramel|Caramel popcorn|کیریمل پاپ کارن|snacks|=Popcorn, caramel coated|auto
chocolate_candy|Milk chocolate (plain)|ملک چاکلیٹ|sweets|=Chocolate candy|auto
chocolate_caramel|Chocolate with caramel filling (Mars/Twix type)|کیریمل چاکلیٹ|sweets|=Chocolate candy, caramel filled|auto
cookie_sugar_wafer|Cream wafer biscuits|کریم ویفر|sweets|=Cookie, sugar wafer|usda:1 medium
cookie_choc_wafer|Chocolate wafer biscuits|چاکلیٹ ویفر|sweets|=Cookie, chocolate wafer|auto
ice_cream_cone_soft|Soft-serve ice cream cone|سافٹ کون|sweets|=Ice cream cone, soft serve, vanilla|auto
ice_cream_cake|Ice cream cake|آئس کریم کیک|sweets|=Ice cream cake|auto
cake_angel|Angel food cake|اینجل کیک|sweets|=Cake, angel food|auto
cake_jelly_roll|Swiss roll (jelly roll)|سوئس رول|sweets|=Cake, jelly roll|auto
doughnut_jelly|Jam doughnut|جام ڈونٹ|sweets|=Doughnut, jelly|auto
doughnut_holes|Doughnut holes / bites|ڈونٹ بائٹس|sweets|=Doughnut holes|auto
pastry_fruit|Fruit-filled pastry|فروٹ پیسٹری|bakery|=Pastry, fruit-filled|auto
pastry_cheese|Cheese-filled pastry|چیز پیسٹری|bakery|=Pastry, cheese-filled|auto
pastry_egg_cheese|Egg and cheese pastry|ایگ چیز پیسٹری|bakery|=Pastry, egg and cheese filled|1 pastry=142
fish_sandwich_grilled|Grilled fish sandwich|گرلڈ فش سینڈوچ|fast_food|=Fish sandwich, grilled|auto
lamb_shish_kebab|Lamb shish kebab with vegetables|مٹن شیش کباب|international|=Lamb shish kabob with vegetables, excluding potatoes|auto
fish_shish_kebab|Fish kebab with vegetables|فش کباب|international|=Fish shish kabob with vegetables, excluding potatoes|auto
prawn_shish_kebab|Prawn kebab with vegetables|جھینگا کباب|international|=Shrimp shish kabob with vegetables, excluding potatoes|auto
grape_leaves_lamb|Stuffed grape leaves with lamb and rice|مٹن دولمہ|international|=Stuffed grape leaves with lamb and rice|auto
rotisserie_thigh|Rotisserie chicken thigh with skin|روسٹ چکن تھائی|international|=Chicken thigh, rotisserie, skin eaten|auto
rotisserie_drumstick|Rotisserie chicken drumstick with skin|روسٹ چکن ڈرم اسٹک|international|=Chicken drumstick, rotisserie, skin eaten|auto
chicken_wing_ff_baked|Baked chicken wings (restaurant)|بیکڈ چکن ونگز|fast_food|=Chicken wing, baked or broiled, from fast food / restaurant|auto
chicken_breast_grilled_ff|Grilled chicken breast with skin (restaurant)|گرلڈ چکن بریسٹ|fast_food|=Chicken breast, baked or broiled, skin eaten, from fast food / restaurant|usda:1 breast
fish_fried_tilapia|Fried tilapia|فرائیڈ تلاپیا|fish|=Fish, tilapia, fried|auto
fish_fried_salmon|Fried salmon|فرائیڈ سالمن|fish|=Fish, salmon, fried|auto
fish_fried_catfish|Fried catfish|فرائیڈ کیٹ فش|fish|=Fish, catfish, fried|auto
fish_fried_trout|Fried trout|فرائیڈ ٹراؤٹ|fish|=Fish, trout, fried|auto
egg_roll_chicken|Chicken egg roll / spring roll|چکن اسپرنگ رول|international|=Egg roll, with chicken or turkey|auto
ramen_veg|Vegetable ramen bowl|ویجی رامن|international|=Ramen bowl, vegetarian|auto
pancakes_chocolate|Chocolate pancakes|چاکلیٹ پین کیک|breakfast|=Pancakes, chocolate|auto
pancake_syrup_only|Pancake syrup|پین کیک سیرپ|condiments|=Pancake syrup|auto
tea_ginger|Ginger tea|ادرک کی چائے|beverages|=Tea, ginger|auto
tea_bubble|Bubble tea|ببل ٹی|beverages|=Tea, bubble|auto
coffee_turkish|Turkish coffee|ترکش کافی|beverages|=Coffee, Turkish|auto
coffee_macchiato|Macchiato|میکیاٹو|beverages|=Coffee, macchiato|auto
juice_drink_sunny|Orange juice drink (not 100% juice)|اورنج ڈرنک|beverages|=Fruit juice drink (Sunny D)|auto
water_enhanced|Vitamin water / enhanced water|وٹامن واٹر|beverages|=Water, enhanced, regular|auto
sugarcane_juice|Sugarcane juice (ganne ka ras)|گنے کا رس|beverages|=Sugar cane beverage|auto
pad_thai_chicken|Pad thai with chicken|پیڈ تھائی|international|=Pad Thai with chicken|auto
fajita_chicken|Chicken fajita|چکن فاجیتا|international|=Fajita, chicken|auto
enchilada_chicken|Chicken enchilada|چکن اینچیلاڈا|international|=Enchilada, chicken|auto
burrito_bowl_chicken|Chicken burrito bowl|چکن بریٹو باؤل|international|=Burrito bowl, chicken|auto
crepe_chocolate|Chocolate (Nutella) crêpe|چاکلیٹ کریپ|sweets|=Crepe, chocolate filled|auto
crepe_fruit|Fruit crêpe|فروٹ کریپ|sweets|=Crepe, fruit filled|auto
gnocchi_potato|Potato gnocchi|نیوکی|international|=Gnocchi, potato|usda:cup
ravioli_cheese_tomato|Cheese ravioli in meat sauce|ریویولی|international|=Ravioli, cheese-filled, with meat sauce|usda:cup
ravioli_meat_cream|Meat ravioli in cream sauce|میٹ ریویولی|international|=Ravioli, meat-filled, with cream sauce|usda:cup
beef_stroganoff_noodles|Beef stroganoff with noodles|بیف اسٹروگنوف|international|=Beef stroganoff with noodles|auto
yogurt_parfait|Yogurt parfait with fruit and granola|یوگرٹ پارفے|breakfast|=Yogurt parfait, with fruit|auto
"""


def parse() -> list[dict]:
    out = []
    for raw in CONCEPTS.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        key, en, ur, cat, pattern, portion = (p.strip() for p in line.split("|"))
        out.append({"key": key, "name": en, "urdu": ur, "category": cat, "pattern": pattern, "portion": portion})
    return out
