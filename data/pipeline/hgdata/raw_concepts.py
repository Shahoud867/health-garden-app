"""Raw and basic foods a Pakistani kitchen uses, mapped to USDA SR Legacy.

One line per food:  key | English | Urdu | category | USDA pattern | portion

- USDA pattern: a regular expression matched (case-insensitive) against the
  USDA description; among matches the shortest description wins (the most
  generic entry). The chosen description is written to the output so every
  mapping can be audited (out/usda_picks.csv).
- portion: "label=grams" (a household measure in grams), or "usda:<text>" to
  take USDA's own measured portion whose label contains <text>.
  Defaults to 100 g.

Pork and pork products are deliberately absent (the audience is Pakistani;
nobody should be offered them in plans).
"""

CONCEPTS = r"""
# ---------- Grains, flours, breads (raw/basic) ----------
atta_wholewheat|Whole wheat flour (atta)|آٹا|grains|^Wheat flour, whole-grain \(Includes|1 cup=120
maida|White flour (maida)|میدہ|grains|^Wheat flour, white, all-purpose, unenriched$|1 cup=125
suji|Semolina (suji)|سوجی|grains|^Semolina, unenriched$|1 tbsp=10
besan|Gram flour (besan)|بیسن|grains|^Chickpea flour \(besan\)$|1 cup=92
rice_basmati_raw|Basmati rice, raw|چاول (کچے)|grains|^Rice, white, long-grain, regular, raw, unenriched$|1 cup=185
rice_white_cooked|Plain boiled rice (white)|سادہ چاول|grains|^Rice, white, long-grain, regular, unenriched, cooked without salt$|1 cup=158
rice_brown_cooked|Brown rice, cooked|براؤن چاول|grains|^Rice, brown, long-grain, cooked \(Includes|1 cup=195
rice_brown_raw|Brown rice, raw|براؤن چاول (کچے)|grains|^Rice, brown, long-grain, raw \(Includes|1 cup=185
oats|Oats, dry|جئی|grains|^Cereals, oats, regular and quick, not fortified, dry$|1/2 cup=40
oats_cooked|Oatmeal porridge (made with water)|دلیہ جئی|grains|^Cereals, oats, regular and quick, unenriched, cooked with water \(includes boiling and microwaving\), without salt$|1 cup=234
daliya|Cracked wheat (daliya / bulgur), cooked|دلیہ|grains|^Bulgur, cooked$|1 cup=182
corn_flour|Maize flour (makai ka atta)|مکئی کا آٹا|grains|^Cornmeal, whole-grain, yellow$|1 cup=122
cornflour|Cornflour (corn starch)|کارن فلور|grains|^Cornstarch$|1 tbsp=8
bajra|Pearl millet (bajra)|باجرہ|grains|^Millet, raw$|1 cup=200
jowar|Sorghum (jowar)|جوار|grains|^Sorghum grain$|1 cup=192
barley|Barley, pearled, raw|جو|grains|^Barley, pearled, raw$|1 cup=200
vermicelli|Vermicelli (seviyan), dry (wheat pasta values)|سویاں|grains|^Pasta, dry, unenriched$|1 cup=60
pasta_dry|Pasta / macaroni, dry|میکرونی|grains|^Pasta, dry, unenriched$|1 cup=105
pasta_cooked|Pasta / macaroni, boiled|ابلی میکرونی|grains|^Pasta, cooked, unenriched, without added salt$|1 cup=140
noodles_egg_cooked|Egg noodles, boiled|نوڈلز|grains|^Noodles, egg, cooked, unenriched, with added salt$|1 cup=160
bread_white|White bread (double roti)|ڈبل روٹی|bakery|^Bread, white, commercially prepared \(includes soft bread crumbs\)$|1 slice=25
bread_brown|Whole wheat (brown) bread|براؤن بریڈ|bakery|^Bread, whole-wheat, commercially prepared$|1 slice=28
bun|Bun / burger bun|بن|bakery|^Rolls, hamburger or hotdog, plain$|1 bun=44
pita|Pita bread|پیٹا بریڈ|bakery|^Bread, pita, white, enriched$|1 pita=60
cornflakes|Cornflakes (generic)|کارن فلیکس|grains|^Cereals ready-to-eat, RALSTON Corn Flakes$|1 cup=28
popcorn|Popcorn, air-popped|پاپ کارن|snacks|^Snacks, popcorn, air-popped$|1 cup=8
puffed_rice|Puffed rice (murmuray)|مرمرے|grains|^Cereals ready-to-eat, rice, puffed, fortified$|1 cup=14
sago|Sago (sabudana)|ساگودانہ|grains|^Tapioca, pearl, dry$|1 tbsp=10

# ---------- Pulses and legumes ----------
masoor_raw|Red lentils (masoor), raw|مسور کی دال|pulses|^Lentils, pink or red, raw$|1/2 cup=96
lentils_cooked|Lentils, boiled (plain)|ابلی دال|pulses|^Lentils, mature seeds, cooked, boiled, without salt$|1 cup=198
moong_raw|Mung beans (moong), raw|مونگ|pulses|^Mung beans, mature seeds, raw$|1/2 cup=104
moong_cooked|Mung beans, boiled|ابلی مونگ|pulses|^Mung beans, mature seeds, cooked, boiled, without salt$|1 cup=202
mash_raw|Black gram (mash / urad), raw|ماش|pulses|^Mungo beans, mature seeds, raw$|1/2 cup=104
mash_cooked|Black gram (mash), boiled|ابلی ماش|pulses|^Mungo beans, mature seeds, cooked, boiled, without salt$|1 cup=180
chana_raw|Chickpeas (kabuli chana), raw|سفید چنے|pulses|^Chickpeas \(garbanzo beans, bengal gram\), mature seeds, raw$|1/2 cup=100
chana_cooked|Chickpeas, boiled|ابلے چنے|pulses|^Chickpeas \(garbanzo beans, bengal gram\), mature seeds, cooked, boiled, without salt$|1 cup=164
chana_canned|Chickpeas, canned, drained|ڈبے کے چنے|pulses|^Chickpeas \(garbanzo beans, bengal gram\), mature seeds, canned, drained, rinsed in tap water$|1 cup=152
rajma_raw|Red kidney beans (lobia/rajma), raw|لوبیا|pulses|^Beans, kidney, red, mature seeds, raw$|1/2 cup=92
rajma_cooked|Red kidney beans, boiled|ابلا لوبیا|pulses|^Beans, kidney, red, mature seeds, cooked, boiled, without salt$|1 cup=177
lobia_white_cooked|Black-eyed beans (white lobia), boiled|سفید لوبیا|pulses|^Cowpeas, common \(blackeyes, crowder, southern\), mature seeds, cooked, boiled, without salt$|1 cup=172
chana_dal_raw|Split chickpeas (chana dal), raw|چنے کی دال|pulses|^Chickpeas \(garbanzo beans, bengal gram\), mature seeds, raw$|1/2 cup=100
peas_dry|Dried split peas, raw|خشک مٹر|pulses|^Peas, green, split, mature seeds, raw$|1/2 cup=98
soybean|Soybeans, raw|سویابین|pulses|^Soybeans, mature seeds, raw$|1/2 cup=93
tofu|Tofu, firm|ٹوفو|pulses|^Tofu, raw, firm, prepared with calcium sulfate$|1/2 cup=126

# ---------- Meat, poultry, fish, eggs (halal cuts) ----------
chicken_breast_raw|Chicken breast, boneless, raw|چکن بریسٹ|meat|^Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw$|1 breast=172
chicken_breast_cooked|Chicken breast, grilled/roasted|گرلڈ چکن بریسٹ|meat|^Chicken, broilers or fryers, breast, meat only, cooked, roasted$|1 breast=172
chicken_thigh_raw|Chicken thigh, boneless, raw|چکن ران|meat|^Chicken, broilers or fryers, dark meat, thigh, meat only, raw$|1 thigh=69
chicken_leg_cooked|Chicken leg, roasted (meat only)|بھنی ہوئی چکن ٹانگ|meat|^Chicken, broilers or fryers, leg, meat only, cooked, roasted$|1 leg=95
chicken_whole_raw|Chicken, whole, meat and skin, raw|مرغی|meat|^Chicken, broilers or fryers, meat and skin, raw$|100 g=100
chicken_meat_raw|Chicken meat (no skin), raw|مرغی کا گوشت|meat|^Chicken, broilers or fryers, meat only, raw$|100 g=100
chicken_liver|Chicken liver, raw|مرغی کی کلیجی|meat|^Chicken, liver, all classes, raw$|1 liver=44
chicken_gizzard|Chicken gizzard, raw|پوٹا|meat|^Chicken, gizzard, all classes, raw$|100 g=100
chicken_mince|Chicken mince, raw|چکن قیمہ|meat|^Chicken, ground, raw$|100 g=100
beef_mince_raw|Beef mince (qeema), 85% lean, raw|گائے کا قیمہ|meat|^Beef, ground, 85% lean meat / 15% fat, raw \(Includes|100 g=100
beef_mince_lean_raw|Beef mince, lean (95%), raw|کم چربی والا قیمہ|meat|^Beef, ground, 95% lean meat / 5% fat, raw$|100 g=100
beef_mince_cooked|Beef mince, cooked (85% lean)|پکا ہوا قیمہ|meat|^Beef, ground, 85% lean meat / 15% fat, crumbles, cooked, pan-browned$|100 g=100
beef_raw|Beef, boneless stew meat, raw|گائے کا گوشت|meat|^Beef, chuck, under blade pot roast or steak, boneless, separable lean and fat, trimmed to 0" fat, all grades, raw$|100 g=100
beef_lean_raw|Beef, lean (round), raw|گائے کا گوشت (کم چربی)|meat|^Beef, round, top round, steak, separable lean only, trimmed to 1/8" fat, all grades, raw$|100 g=100
beef_liver|Beef liver, raw|گائے کی کلیجی|meat|^Beef, variety meats and by-products, liver, raw$|100 g=100
beef_shank|Beef shank (nalli), lean, raw|نلی|meat|^Beef, shank crosscuts, separable lean only, trimmed to 1/4" fat, choice, raw$|100 g=100
beef_brain|Brain (maghaz), beef, raw|مغز|meat|^Beef, variety meats and by-products, brain, raw$|100 g=100
beef_tongue|Tongue (zaban), beef, raw|زبان|meat|^Beef, variety meats and by-products, tongue, raw$|100 g=100
beef_trotters_tripe|Tripe (ojhri), beef, raw|اوجھڑی|meat|^Beef, variety meats and by-products, tripe, raw$|100 g=100
mutton_raw|Mutton / lamb, raw (lean and fat)|بکرے کا گوشت|meat|^Lamb, composite of trimmed retail cuts, separable lean and fat, trimmed to 1/4" fat, choice, raw$|100 g=100
mutton_lean_raw|Mutton / lamb, lean, raw|بکرے کا گوشت (کم چربی)|meat|^Lamb, composite of trimmed retail cuts, separable lean only, trimmed to 1/4" fat, choice, raw$|100 g=100
mutton_mince|Lamb mince, raw|بکرے کا قیمہ|meat|^Lamb, ground, raw$|100 g=100
lamb_chops|Lamb chops (rib), raw|چانپ|meat|^Lamb, rib, separable lean and fat, trimmed to 1/4" fat, choice, raw$|100 g=100
goat_raw|Goat meat, raw|بکری کا گوشت|meat|^Game meat, goat, raw$|100 g=100
goat_cooked|Goat meat, roasted|بھنا بکری کا گوشت|meat|^Game meat, goat, cooked, roasted$|100 g=100
lamb_liver|Lamb liver (kaleji), raw|کلیجی|meat|^Lamb, variety meats and by-products, liver, raw$|100 g=100
lamb_kidney|Lamb kidney (gurda), raw|گردے|meat|^Lamb, variety meats and by-products, kidneys, raw$|100 g=100
veal_raw|Veal, raw|بچھڑے کا گوشت|meat|^Veal, composite of trimmed retail cuts, separable lean and fat, raw$|100 g=100
quail|Quail (batair), raw|بٹیر|meat|^Quail, meat only, raw$|1 bird=92
duck|Duck, raw (meat only)|بطخ|meat|^Duck, domesticated, meat only, raw$|100 g=100
turkey|Turkey breast, raw|ٹرکی|meat|^Turkey, whole, breast, meat only, raw$|100 g=100
egg_whole|Egg, whole, raw|انڈا|eggs|^Egg, whole, raw, fresh$|1 large=50
egg_boiled|Egg, hard-boiled|ابلا انڈا|eggs|^Egg, whole, cooked, hard-boiled$|1 large=50
egg_fried|Egg, fried|تلا ہوا انڈا|eggs|^Egg, whole, cooked, fried$|1 large=46
egg_scrambled|Egg, scrambled|انڈا بھجیا|eggs|^Egg, whole, cooked, scrambled$|1 large=61
egg_poached|Egg, poached|پوچ انڈا|eggs|^Egg, whole, cooked, poached$|1 large=50
egg_white|Egg white, raw|انڈے کی سفیدی|eggs|^Egg, white, raw, fresh$|1 large=33
egg_yolk|Egg yolk, raw|انڈے کی زردی|eggs|^Egg, yolk, raw, fresh$|1 large=17
egg_desi_duck|Duck egg, raw|بطخ کا انڈا|eggs|^Egg, duck, whole, fresh, raw$|1 egg=70
fish_carp|Carp, raw (rohu is a carp)|روہو مچھلی|fish|^Fish, carp, raw$|100 g=100
fish_carp_cooked|Fish, carp, cooked|پکی ہوئی مچھلی|fish|^Fish, carp, cooked, dry heat$|100 g=100
fish_tilapia|Tilapia, raw|تلاپیا|fish|^Fish, tilapia, raw$|100 g=100
fish_pomfret|Pomfret (butterfish), raw|پاپلیٹ|fish|^Fish, butterfish, raw$|100 g=100
fish_mackerel|Mackerel (bangra), raw|بنگڑا|fish|^Fish, mackerel, Atlantic, raw$|100 g=100
fish_sardine_canned|Sardines, canned in oil|ڈبے کی سارڈین|fish|^Fish, sardine, Atlantic, canned in oil, drained solids with bone$|1 can=92
fish_tuna_canned|Tuna, canned in water|ڈبے کی ٹونا|fish|^Fish, tuna, light, canned in water, drained solids \(Includes|1 can=165
fish_tuna_oil|Tuna, canned in oil|ڈبے کی ٹونا (تیل)|fish|^Fish, tuna, light, canned in oil, drained solids$|1 can=171
fish_salmon|Salmon, raw|سالمن|fish|^Fish, salmon, Atlantic, farmed, raw$|100 g=100
fish_catfish|Catfish (singhara/khagga), raw|سنگھاڑا مچھلی|fish|^Fish, catfish, channel, wild, raw$|100 g=100
fish_snapper|Snapper (red), raw|سرخ مچھلی|fish|^Fish, snapper, mixed species, raw$|100 g=100
fish_shad|Shad, raw (palla is a shad)|پلا مچھلی|fish|^Fish, shad, american, raw$|100 g=100
fish_cod|White fish (cod), raw|سفید مچھلی|fish|^Fish, cod, Atlantic, raw$|100 g=100
prawns_raw|Prawns / shrimp, raw|جھینگے|fish|^Crustaceans, shrimp, raw|100 g=100
prawns_cooked|Prawns / shrimp, cooked|پکے جھینگے|fish|^Crustaceans, shrimp, cooked|100 g=100
crab|Crab, cooked|کیکڑا|fish|^Crustaceans, crab, blue, cooked, moist heat$|100 g=100

# ---------- Dairy ----------
milk_whole|Milk, whole (full cream)|دودھ|dairy|^Milk, whole, 3.25% milkfat, with added vitamin D$|1 glass=244
milk_buffalo|Buffalo milk|بھینس کا دودھ|dairy|^Milk, indian buffalo, fluid$|1 glass=244
milk_goat|Goat milk|بکری کا دودھ|dairy|^Milk, goat, fluid, with added vitamin D$|1 glass=244
milk_lowfat|Milk, low-fat (1%)|کم چکنائی والا دودھ|dairy|^Milk, lowfat, fluid, 1% milkfat, with added vitamin A and vitamin D$|1 glass=244
milk_skim|Milk, skimmed|بالائی کے بغیر دودھ|dairy|^Milk, nonfat, fluid, with added vitamin A and vitamin D \(fat free or skim\)$|1 glass=245
milk_powder|Milk powder, whole|خشک دودھ|dairy|^Milk, dry, whole, without added vitamin D$|1 tbsp=8
milk_condensed|Condensed milk, sweetened|کنڈینسڈ ملک|dairy|^Milk, canned, condensed, sweetened$|1 tbsp=19
milk_evaporated|Evaporated milk|ایویپوریٹڈ ملک|dairy|^Milk, canned, evaporated, with added vitamin D and without added vitamin A$|1 tbsp=16
dahi|Yogurt (dahi), plain whole milk|دہی|dairy|^Yogurt, plain, whole milk$|1 katori=150
dahi_lowfat|Yogurt, plain low-fat|کم چکنائی والا دہی|dairy|^Yogurt, plain, low fat$|1 katori=150
lassi_base_buttermilk|Buttermilk (chaach), low-fat|لسی (پھیکی)|dairy|^Milk, buttermilk, fluid, cultured, lowfat$|1 glass=245
cream|Cream (malai), heavy|بالائی|dairy|^Cream, fluid, heavy whipping$|1 tbsp=15
cream_light|Cream, light (table cream)|کریم|dairy|^Cream, fluid, light \(coffee cream or table cream\)$|1 tbsp=15
butter|Butter, salted|مکھن|fats|^Butter, salted$|1 tbsp=14
ghee|Ghee (clarified butter)|دیسی گھی|fats|^Butter oil, anhydrous$|1 tbsp=13
cheese_cheddar|Cheddar cheese|چیڈر چیز|dairy|^Cheese, cheddar \(Includes|1 slice=28
cheese_mozzarella|Mozzarella cheese|موزریلا|dairy|^Cheese, mozzarella, whole milk$|1 oz=28
cheese_processed|Processed cheese slice|چیز سلائس|dairy|^Cheese, pasteurized process, American, fortified with vitamin D$|1 slice=21
cheese_cream|Cream cheese|کریم چیز|dairy|^Cheese, cream$|1 tbsp=15
cottage_cheese|Cottage cheese|کاٹیج چیز|dairy|^Cheese, cottage, creamed, large or small curd$|1/2 cup=113
ice_cream_vanilla|Ice cream, vanilla|آئس کریم|sweets|^Ice creams, vanilla$|1 scoop=66
ice_cream_rich|Ice cream, premium (rich)|آئس کریم (رچ)|sweets|^Ice creams, vanilla, rich$|1 scoop=74

# ---------- Fats and oils ----------
oil_vegetable|Cooking oil (vegetable)|کوکنگ آئل|fats|^Oil, vegetable, soybean, refined$|1 tbsp=13.6
oil_canola|Canola oil|کینولا آئل|fats|^Oil, canola$|1 tbsp=14
oil_sunflower|Sunflower oil|سورج مکھی کا تیل|fats|^Oil, sunflower, linoleic \(less than 60%\)$|1 tbsp=13.6
oil_olive|Olive oil|زیتون کا تیل|fats|^Oil, olive, salad or cooking$|1 tbsp=13.5
oil_mustard|Mustard oil|سرسوں کا تیل|fats|^Oil, mustard$|1 tbsp=14
oil_corn|Corn oil|کارن آئل|fats|^Oil, corn, industrial and retail, all purpose salad or cooking$|1 tbsp=14
oil_coconut|Coconut oil|ناریل کا تیل|fats|^Oil, coconut$|1 tbsp=13.6
banaspati|Vegetable ghee (banaspati / shortening)|بناسپتی گھی|fats|^Shortening, household, soybean \(partially hydrogenated\)-cottonseed \(partially hydrogenated\)$|1 tbsp=13.6
margarine|Margarine|مارجرین|fats|^Margarine, regular, 80% fat, composite, stick, with salt$|1 tbsp=14
mayonnaise|Mayonnaise|مایونیز|condiments|^Salad dressing, mayonnaise, regular$|1 tbsp=14

# ---------- Vegetables ----------
potato_raw|Potato, raw|آلو|vegetables|^Potatoes, flesh and skin, raw$|1 medium=213
potato_boiled|Potato, boiled|ابلا آلو|vegetables|^Potatoes, boiled, cooked without skin, flesh, without salt$|1 medium=136
potato_fries|French fries|فرنچ فرائز|snacks|^Potatoes, french fried, all types, salt not added in processing, frozen, oven-heated$|1 portion=100
sweet_potato|Sweet potato (shakarkandi), baked|شکرقندی|vegetables|^Sweet potato, cooked, baked in skin, flesh, without salt$|1 medium=114
onion|Onion|پیاز|vegetables|^Onions, raw$|1 medium=110
tomato|Tomato|ٹماٹر|vegetables|^Tomatoes, red, ripe, raw, year round average$|1 medium=123
tomato_paste|Tomato paste|ٹماٹر پیسٹ|vegetables|^Tomato products, canned, paste, without salt added \(Includes|1 tbsp=16
garlic|Garlic|لہسن|vegetables|^Garlic, raw$|1 clove=3
ginger|Ginger, fresh|ادرک|vegetables|^Ginger root, raw$|1 tsp=2
green_chilli|Green chilli|ہری مرچ|vegetables|^Peppers, hot chili, green, raw$|1 chilli=45
capsicum|Capsicum (shimla mirch)|شملہ مرچ|vegetables|^Peppers, sweet, green, raw$|1 medium=119
spinach|Spinach (palak), raw|پالک|vegetables|^Spinach, raw$|1 cup=30
spinach_cooked|Spinach, boiled|ابلی پالک|vegetables|^Spinach, cooked, boiled, drained, without salt$|1 cup=180
mustard_greens|Mustard greens (sarson), raw|سرسوں کا ساگ|vegetables|^Mustard greens, raw$|1 cup=56
mustard_greens_cooked|Mustard greens, boiled|ابلا ساگ|vegetables|^Mustard greens, cooked, boiled, drained, without salt$|1 cup=140
cauliflower|Cauliflower (gobhi)|گوبھی|vegetables|^Cauliflower, raw$|1 cup=107
cabbage|Cabbage (band gobhi)|بند گوبھی|vegetables|^Cabbage, raw$|1 cup=89
carrot|Carrot (gajar)|گاجر|vegetables|^Carrots, raw$|1 medium=61
radish|Radish (mooli)|مولی|vegetables|^Radishes, oriental, raw$|1 medium=338
turnip|Turnip (shaljam)|شلجم|vegetables|^Turnips, raw$|1 medium=122
peas_green|Green peas (matar)|مٹر|vegetables|^Peas, green, raw$|1 cup=145
peas_frozen|Green peas, frozen, boiled|منجمد مٹر|vegetables|^Peas, green, frozen, cooked, boiled, drained, without salt$|1 cup=160
okra|Okra (bhindi)|بھنڈی|vegetables|^Okra, raw$|1 cup=100
eggplant|Eggplant (baingan)|بینگن|vegetables|^Eggplant, raw$|1 cup=82
bottle_gourd|Bottle gourd (lauki/ghiya)|لوکی|vegetables|^Gourd, white-flowered \(calabash\), raw$|1 cup=116
bitter_gourd|Bitter gourd (karela)|کریلا|vegetables|^Balsam-pear \(bitter gourd\), pods, raw$|1 cup=93
ridge_gourd|Ridge gourd (tori)|توری|vegetables|^Gourd, dishcloth \(towelgourd\), raw$|1 cup=95
pumpkin|Pumpkin (kaddu)|کدو|vegetables|^Pumpkin, raw$|1 cup=116
zucchini|Zucchini|زکینی|vegetables|^Squash, summer, zucchini, includes skin, raw$|1 cup=124
cucumber|Cucumber (kheera)|کھیرا|vegetables|^Cucumber, with peel, raw$|1 medium=301
lettuce|Lettuce (salad patta)|سلاد پتہ|vegetables|^Lettuce, iceberg \(includes crisphead types\), raw$|1 cup=72
beetroot|Beetroot (chukandar)|چقندر|vegetables|^Beets, raw$|1 medium=82
lotus_root|Lotus root (kamal kakri / bhein)|کمل ککڑی|vegetables|^Lotus root, raw$|1 cup=120
arvi|Taro (arvi)|اروی|vegetables|^Taro, raw$|1 cup=104
corn_sweet|Sweet corn (bhutta)|بھٹا|vegetables|^Corn, sweet, yellow, raw$|1 ear=90
corn_boiled|Sweet corn, boiled|ابلا بھٹا|vegetables|^Corn, sweet, yellow, cooked, boiled, drained, without salt$|1 ear=77
mushrooms|Mushrooms|کھمبی|vegetables|^Mushrooms, white, raw$|1 cup=70
green_beans|Green beans (phaliyan)|پھلیاں|vegetables|^Beans, snap, green, raw$|1 cup=100
coriander_leaves|Fresh coriander (dhania)|ہرا دھنیا|herbs|^Coriander \(cilantro\) leaves, raw$|1 tbsp=1
mint_leaves|Fresh mint (podina)|پودینہ|herbs|^Peppermint, fresh$|1 tbsp=3.2
spring_onion|Spring onion (hara pyaz)|ہرا پیاز|vegetables|^Onions, spring or scallions \(includes tops and bulb\), raw$|1 medium=15
lemon_juice|Lemon juice|لیموں کا رس|condiments|^Lemon juice, raw$|1 tbsp=15
broccoli|Broccoli|بروکلی|vegetables|^Broccoli, raw$|1 cup=91
leek|Leek|لیک|vegetables|^Leeks, \(bulb and lower leaf-portion\), raw$|1 leek=89
celery|Celery|سیلری|vegetables|^Celery, raw$|1 stalk=40
colocasia_leaves|Colocasia leaves (arvi ke patte), cooked|اروی کے پتے|vegetables|^Taro leaves, cooked, steamed, without salt$|1 cup=145
jackfruit|Jackfruit (kathal)|کٹہل|fruits|^Jackfruit, raw$|1 cup=165
drumstick|Drumstick pods (sohanjna)|سہانجنا|vegetables|^Drumstick pods, raw$|1 cup=100
tinda_pumpkin_cooked|Pumpkin, boiled|ابلا کدو|vegetables|^Pumpkin, cooked, boiled, drained, without salt$|1 cup=245
mixed_veg_frozen|Mixed vegetables, frozen, boiled|ملی جلی سبزیاں|vegetables|^Vegetables, mixed, frozen, cooked, boiled, drained, without salt$|1 cup=182

# ---------- Fruits ----------
mango|Mango (aam)|آم|fruits|^Mangos, raw$|1 mango=336
banana|Banana (kela)|کیلا|fruits|^Bananas, raw$|1 medium=118
apple|Apple (saib)|سیب|fruits|^Apples, raw, with skin \(Includes|1 medium=182
orange|Orange / kinnow (malta)|کینو|fruits|^Oranges, raw, all commercial varieties$|1 orange=131
mandarin|Mandarin / kinnow|کینو|fruits|^Tangerines, \(mandarin oranges\), raw$|1 fruit=88
guava|Guava (amrood)|امرود|fruits|^Guavas, common, raw$|1 fruit=55
pomegranate|Pomegranate (anar)|انار|fruits|^Pomegranates, raw$|1/2 cup seeds=87
grapes|Grapes (angoor)|انگور|fruits|^Grapes, red or green \(European type, such as Thompson seedless\), raw$|1 cup=151
watermelon|Watermelon (tarbooz)|تربوز|fruits|^Watermelon, raw$|1 cup=152
melon|Melon (kharbooza)|خربوزہ|fruits|^Melons, cantaloupe, raw$|1 cup=160
papaya|Papaya (papita)|پپیتا|fruits|^Papayas, raw$|1 cup=145
peach|Peach (aaroo)|آڑو|fruits|^Peaches, yellow, raw$|1 medium=150
plum|Plum (aloo bukhara)|آلو بخارا|fruits|^Plums, raw$|1 fruit=66
apricot|Apricot (khubani)|خوبانی|fruits|^Apricots, raw$|1 fruit=35
apricot_dried|Dried apricot|خشک خوبانی|dried_fruit|^Apricots, dried, sulfured, uncooked$|1 piece=7
pear|Pear (nashpati)|ناشپاتی|fruits|^Pears, raw$|1 medium=178
strawberry|Strawberry|اسٹرابیری|fruits|^Strawberries, raw$|1 cup=152
cherries|Cherries|چیری|fruits|^Cherries, sweet, raw$|1 cup=138
lychee|Lychee|لیچی|fruits|^Litchis, raw$|1 fruit=10
pineapple|Pineapple (ananas)|انناس|fruits|^Pineapple, raw, all varieties$|1 cup=165
chikoo|Sapodilla (chikoo)|چیکو|fruits|^Sapodilla, raw$|1 fruit=170
jamun|Java plum (jamun)|جامن|fruits|^Java-plum, \(jambolan\), raw$|1 cup=135
mulberries|Mulberries (shahtoot)|شہتوت|fruits|^Mulberries, raw$|1 cup=140
fig|Fig, fresh (anjeer)|انجیر|fruits|^Figs, raw$|1 medium=50
fig_dried|Dried fig (anjeer)|خشک انجیر|dried_fruit|^Figs, dried, uncooked$|1 fig=8
dates|Dates (khajoor)|کھجور|dried_fruit|^Dates, deglet noor$|1 date=7
dates_medjool|Dates, Medjool|کھجور (میڈجول)|dried_fruit|^Dates, medjool$|1 date=24
raisins|Raisins (kishmish)|کشمش|dried_fruit|^Raisins, dark, seedless \(Includes|1 tbsp=9
coconut_fresh|Coconut, fresh (khopra)|ناریل|fruits|^Nuts, coconut meat, raw$|1 piece=45
coconut_dry|Coconut, desiccated|خشک ناریل|dried_fruit|^Nuts, coconut meat, dried \(desiccated\), not sweetened$|1 tbsp=5
lemon|Lemon (nimbu)|لیموں|fruits|^Lemons, raw, without peel$|1 lemon=58
tamarind|Tamarind (imli)|املی|fruits|^Tamarinds, raw$|1 tbsp=8
avocado|Avocado|ایووکاڈو|fruits|^Avocados, raw, all commercial varieties$|1/2 fruit=100
kiwi|Kiwi|کیوی|fruits|^Kiwifruit, green, raw$|1 fruit=69
persimmon|Persimmon (japani phal)|جاپانی پھل|fruits|^Persimmons, japanese, raw$|1 fruit=168
loquat|Loquat (lokat)|لوکاٹ|fruits|^Loquats, raw$|1 fruit=10
custard_apple|Custard apple (sharifa)|شریفہ|fruits|^Sugar-apples, \(sweetsop\), raw$|1 fruit=155
olives|Olives, green|زیتون|fruits|^Olives, pickled, canned or bottled, green$|5 olives=17
blueberries|Blueberries|بلیو بیری|fruits|^Blueberries, raw$|1 cup=148

# ---------- Nuts and seeds ----------
almonds|Almonds (badam)|بادام|nuts|^Nuts, almonds$|10 almonds=12
walnuts|Walnuts (akhrot)|اخروٹ|nuts|^Nuts, walnuts, english$|1 oz=28
cashews|Cashews (kaju)|کاجو|nuts|^Nuts, cashew nuts, raw$|10 cashews=15
pistachios|Pistachios (pista)|پستہ|nuts|^Nuts, pistachio nuts, raw$|10 pistachios=7
peanuts|Peanuts (moongphali)|مونگ پھلی|nuts|^Peanuts, all types, raw$|1 handful=28
peanuts_roasted|Peanuts, dry roasted|بھنی مونگ پھلی|nuts|^Peanuts, all types, dry-roasted, without salt$|1 handful=28
peanut_butter|Peanut butter|پینٹ بٹر|nuts|^Peanut butter, smooth style, without salt$|1 tbsp=16
pine_nuts|Pine nuts (chilgoza)|چلغوزہ|nuts|^Nuts, pine nuts, pinyon, dried$|1 tbsp=9
sesame|Sesame seeds (til)|تل|nuts|^Seeds, sesame seeds, whole, dried$|1 tbsp=9
flaxseed|Flaxseed (alsi)|السی|nuts|^Seeds, flaxseed$|1 tbsp=10
chia|Chia seeds|چیا سیڈز|nuts|^Seeds, chia seeds, dried$|1 tbsp=12
pumpkin_seeds|Pumpkin seeds|کدو کے بیج|nuts|^Seeds, pumpkin and squash seed kernels, dried$|1 tbsp=8
sunflower_seeds|Sunflower seeds|سورج مکھی کے بیج|nuts|^Seeds, sunflower seed kernels, dried$|1 tbsp=9
lotus_seeds|Lotus seeds (makhana)|مکھانے|nuts|^Seeds, lotus seeds, dried$|1 cup=32
watermelon_seeds|Watermelon seed kernels (magaz)|تربوز کے بیج|nuts|^Seeds, watermelon seed kernels, dried$|1 tbsp=7

# ---------- Sugar, sweeteners ----------
sugar|Sugar (cheeni)|چینی|sweeteners|^Sugars, granulated$|1 tsp=4.2
brown_sugar|Brown sugar|براؤن شوگر|sweeteners|^Sugars, brown$|1 tsp=4.6
honey|Honey (shehad)|شہد|sweeteners|^Honey$|1 tbsp=21
jam|Jam (mixed fruit)|جام|sweeteners|^Jams and preserves$|1 tbsp=20
chocolate_dark|Dark chocolate (70–85%)|ڈارک چاکلیٹ|sweets|^Chocolate, dark, 70-85% cacao solids$|1 square=10
chocolate_milk_bar|Milk chocolate|ملک چاکلیٹ|sweets|^Candies, milk chocolate$|1 bar=44
cocoa_powder|Cocoa powder|کوکو پاؤڈر|sweets|^Cocoa, dry powder, unsweetened$|1 tbsp=5

# ---------- Spices, condiments ----------
salt|Salt|نمک|spices|^Salt, table$|1 tsp=6
black_pepper|Black pepper|کالی مرچ|spices|^Spices, pepper, black$|1 tsp=2.3
red_chilli_powder|Red chilli powder|لال مرچ|spices|^Spices, chili powder$|1 tsp=2.7
turmeric|Turmeric (haldi)|ہلدی|spices|^Spices, turmeric, ground$|1 tsp=3
cumin|Cumin (zeera)|زیرہ|spices|^Spices, cumin seed$|1 tsp=2
coriander_seed|Coriander powder (dhania)|دھنیا پاؤڈر|spices|^Spices, coriander seed$|1 tsp=1.8
curry_powder|Curry powder (spice mix)|کری پاؤڈر|spices|^Spices, curry powder$|1 tsp=2
cinnamon|Cinnamon (darchini)|دار چینی|spices|^Spices, cinnamon, ground$|1 tsp=2.6
cardamom|Cardamom (elaichi)|الائچی|spices|^Spices, cardamom$|1 tsp=2
cloves|Cloves (laung)|لونگ|spices|^Spices, cloves, ground$|1 tsp=2.1
fennel|Fennel seeds (saunf)|سونف|spices|^Spices, fennel seed$|1 tsp=2
fenugreek_seed|Fenugreek seeds (methi dana)|میتھی دانہ|spices|^Spices, fenugreek seed$|1 tsp=3.7
mustard_seed|Mustard seeds (rai)|رائی|spices|^Spices, mustard seed, ground$|1 tsp=2
nigella_like_poppy|Poppy seeds (khashkhash)|خشخاش|spices|^Spices, poppy seed$|1 tsp=2.8
saffron|Saffron (zafran)|زعفران|spices|^Spices, saffron$|1 pinch=0.1
bay_leaf|Bay leaf (tez patta)|تیز پتہ|spices|^Spices, bay leaf$|1 leaf=0.2
nutmeg|Nutmeg (jaiphal)|جائفل|spices|^Spices, nutmeg, ground$|1 tsp=2.2
ginger_powder|Ginger powder (sonth)|سونٹھ|spices|^Spices, ginger, ground$|1 tsp=1.8
vinegar|Vinegar (sirka)|سرکہ|condiments|^Vinegar, distilled$|1 tbsp=15
soy_sauce|Soy sauce|سویا ساس|condiments|^Soy sauce made from soy and wheat \(shoyu\)$|1 tbsp=16
ketchup|Tomato ketchup|کیچپ|condiments|^Catsup$|1 tbsp=17
mustard_sauce|Mustard (prepared)|مسٹرڈ ساس|condiments|^Mustard, prepared, yellow$|1 tsp=5
chili_sauce|Chilli sauce|چلی ساس|condiments|^Sauce, hot chile, sriracha$|1 tsp=6
baking_soda|Baking soda|کھانے کا سوڈا|other|^Leavening agents, baking soda$|1 tsp=4.6
yeast|Dry yeast|خمیر|other|^Leavening agents, yeast, baker's, active dry$|1 tsp=4

# ---------- Beverages (basic) ----------
water|Water|پانی|beverages|^Beverages, water, tap, drinking$|1 glass=240
tea_black|Tea, black (brewed, no milk/sugar)|قہوہ (کالی چائے)|beverages|^Beverages, tea, black, brewed, prepared with tap water$|1 cup=240
tea_green|Green tea (sabz chai)|سبز چائے|beverages|^Beverages, tea, green, brewed, regular$|1 cup=245
coffee_black|Coffee, black|بلیک کافی|beverages|^Beverages, coffee, brewed, prepared with tap water$|1 cup=237
coffee_instant_powder|Instant coffee powder|انسٹنٹ کافی|beverages|^Beverages, coffee, instant, regular, powder$|1 tsp=1.8
cola|Cola (soft drink)|کولا|beverages|^Beverages, carbonated, cola, regular$|1 can=368
lemon_soda|Lemon-lime soda|لیموں سوڈا|beverages|^Beverages, carbonated, lemon-lime soda, no caffeine$|1 can=368
orange_juice|Orange juice, fresh|مالٹے کا جوس|beverages|^Orange juice, raw \(Includes|1 glass=248
apple_juice|Apple juice (unsweetened)|سیب کا جوس|beverages|^Apple juice, canned or bottled, unsweetened, without added ascorbic acid$|1 glass=248
mango_nectar|Mango drink / nectar|آم کا جوس|beverages|^Mango nectar, canned$|1 glass=251
coconut_water|Coconut water|ناریل پانی|beverages|^Nuts, coconut water \(liquid from coconuts\)$|1 cup=240
energy_drink|Energy drink|انرجی ڈرنک|beverages|^Beverages, Energy drink, RED BULL$|1 can=250
# --- added for coverage of the previous dataset
prunes|Dried plums (aloo bukhara)|آلو بخارا|dried_fruit|=Plums, dried (prunes), uncooked|5 pieces=48
tapioca_pearls|Tapioca pearls (sabudana), dry|ساگودانہ|grains|=Tapioca, pearl, dry|1 tbsp=10
water_chestnut|Water chestnut (singhara), raw|سنگھاڑا|vegetables|=Waterchestnuts, chinese, (matai), raw|100 g=100
squid|Squid, raw|اسکوئڈ|fish|=Mollusks, squid, mixed species, raw|100 g=100
trout|Trout, raw|ٹراؤٹ مچھلی|fish|=Fish, trout, rainbow, wild, raw|100 g=100
beef_brisket|Beef brisket, lean and fat, raw|بیف برسکٹ|meat|=Beef, brisket, whole, separable lean and fat, trimmed to 1/8" fat, all grades, raw|100 g=100
lamb_leg|Lamb / mutton leg (raan), raw|ران کا گوشت|meat|=Lamb, leg, whole (shank and sirloin), separable lean and fat, trimmed to 1/4" fat, choice, raw|100 g=100
duck_meat|Duck meat, raw|بطخ کا گوشت|meat|=Duck, domesticated, meat only, raw|100 g=100
tahini|Tahini (sesame paste)|تل کا پیسٹ|condiments|=Seeds, sesame butter, tahini, from roasted and toasted kernels (most common type)|1 tbsp=15
soy_milk|Soy milk, unsweetened|سویا دودھ|beverages|=Soymilk, original and vanilla, light, unsweetened, with added calcium, vitamins A and D|1 glass=245
almond_milk|Almond milk, unsweetened|بادام کا دودھ|beverages|=Beverages, almond milk, unsweetened, shelf stable|1 glass=240
rice_milk|Rice milk, unsweetened|چاول کا دودھ|beverages|=Beverages, rice milk, unsweetened|1 glass=240
baking_powder|Baking powder|بیکنگ پاؤڈر|condiments|=Leavening agents, baking powder, double-acting, sodium aluminum sulfate|1 tsp=4.6
vanilla_extract|Vanilla essence/extract|ونیلا ایسنس|condiments|=Vanilla extract|1 tsp=4.2
nori|Seaweed (nori), raw|سمندری گھاس|vegetables|=Seaweed, laver, raw|1 sheet=2.6
spirulina|Spirulina, dried|اسپیرولینا|condiments|=Seaweed, spirulina, dried|1 tbsp=7
whey_dried|Whey powder (sweet, dried)|وے پاؤڈر|dairy|=Whey, sweet, dried|1 scoop=30
anise_seed|Aniseed (saunf, sweet)|سونف (انیسون)|spices|=Spices, anise seed|1 tsp=2.1
poppy_seed|Poppy seeds (khashkhash)|خشخاش|spices|=Spices, poppy seed|1 tsp=2.8
mace|Mace (javitri)|جاوتری|spices|=Spices, mace, ground|1 tsp=1.7
cod_cooked|Cod, baked|کاڈ مچھلی (بیکڈ)|fish|=Fish, cod, Atlantic, cooked, dry heat|1 fillet=180
mackerel_cooked|Mackerel, baked|میکرل (بیکڈ)|fish|=Fish, mackerel, Atlantic, cooked, dry heat|1 fillet=88
scallops|Scallops, raw|اسکیلپس|fish|=Mollusks, scallop, mixed species, raw|100 g=100
lobster|Lobster, cooked|لابسٹر|fish|=Crustaceans, lobster, northern, cooked, moist heat|100 g=100

# ===== 2026-12-24 expansion (owner asked for full coverage). Each line resolved and reviewed with tools/resolve.py =====
# ---------- Restaurant chains present in Pakistan (USDA lab analysis of the US menu item) ----------
ff_mcd_big_mac|McDonald's Big Mac|بگ میک|fast_food|^McDONALD'S, BIG MAC$|usda:1 item
ff_mcd_hamburger|McDonald's Hamburger|میکڈونلڈز ہیمبرگر|fast_food|^McDONALD'S, Hamburger$|auto
ff_mcd_cheeseburger|McDonald's Cheeseburger|میکڈونلڈز چیز برگر|fast_food|^McDONALD'S, Cheeseburger$|usda:1 item
ff_mcd_double_cheeseburger|McDonald's Double Cheeseburger|ڈبل چیز برگر|fast_food|^McDONALD'S, Double Cheeseburger$|auto
ff_mcd_quarter_pounder|McDonald's Quarter Pounder|کوارٹر پاؤنڈر|fast_food|^McDONALD'S, QUARTER POUNDER$|auto
ff_mcd_quarter_pounder_cheese|McDonald's Quarter Pounder with Cheese|کوارٹر پاؤنڈر چیز|fast_food|^McDONALD'S, QUARTER POUNDER with Cheese$|usda:1 item
ff_mcd_mcchicken|McDonald's McChicken|میک چکن|fast_food|^McDONALD'S, McCHICKEN Sandwich$|auto
ff_mcd_filet_o_fish|McDonald's Filet-O-Fish|فلے او فش|fast_food|^McDONALD'S, FILET-O-FISH$|auto
ff_mcd_nuggets|McDonald's Chicken McNuggets|میک نگٹس|fast_food|^McDONALD'S, Chicken McNUGGETS$|usda:6 pieces
ff_mcd_fries|McDonald's French Fries|میکڈونلڈز فرائز|fast_food|^McDONALD'S, french fries$|auto
ff_mcd_hash_brown|McDonald's Hash Brown|ہیش براؤن|fast_food|^McDONALD'S, Hash Brown$|auto
ff_mcd_egg_mcmuffin|McDonald's Egg McMuffin|ایگ میک مفن|fast_food|^McDONALD'S, Egg McMUFFIN$|auto
ff_mcd_big_breakfast|McDonald's Big Breakfast|بگ بریک فاسٹ|fast_food|^McDONALD'S, BIG BREAKFAST$|usda:1 item
ff_mcd_hotcakes|McDonald's Hotcakes with syrup and margarine|ہاٹ کیکس|fast_food|^McDONALD'S, Hotcakes \(with 2 pats|auto
ff_mcd_mcflurry_oreo|McDonald's McFlurry with Oreo|میک فلری اوریو|sweets|^McDONALD'S, McFLURRY with OREO|usda:1 regular
ff_mcd_sundae_fudge|McDonald's Hot Fudge Sundae|ہاٹ فج سنڈے|sweets|^McDONALD'S, Hot Fudge Sundae$|usda:1 item
ff_mcd_sundae_caramel|McDonald's Hot Caramel Sundae|کیریمل سنڈے|sweets|^McDONALD'S, Hot Caramel Sundae$|usda:1 item
ff_mcd_sundae_strawberry|McDonald's Strawberry Sundae|اسٹرابیری سنڈے|sweets|^McDONALD'S, Strawberry Sundae$|usda:1 item
ff_mcd_cone|McDonald's Vanilla Cone|کون آئس کریم|sweets|^McDONALD'S, Vanilla Reduced Fat Ice Cream Cone$|usda:1 item
ff_kfc_original_breast|KFC Original Recipe chicken breast|کے ایف سی چکن بریسٹ|fast_food|^KFC, Fried Chicken, ORIGINAL RECIPE, Breast, meat and skin with breading$|auto
ff_kfc_original_thigh|KFC Original Recipe chicken thigh|کے ایف سی چکن تھائی|fast_food|^KFC, Fried Chicken, ORIGINAL RECIPE, Thigh, meat and skin with breading$|auto
ff_kfc_original_drumstick|KFC Original Recipe drumstick|کے ایف سی ڈرم اسٹک|fast_food|^KFC, Fried Chicken, ORIGINAL RECIPE, Drumstick, meat and skin with breading$|auto
ff_kfc_original_wing|KFC Original Recipe wing|کے ایف سی ونگ|fast_food|^KFC, Fried Chicken, ORIGINAL RECIPE, Wing, meat and skin with breading$|auto
ff_kfc_crispy_breast|KFC Extra Crispy (hot and crispy) chicken breast|ہاٹ اینڈ کرسپی بریسٹ|fast_food|^KFC, Fried Chicken, EXTRA CRISPY, Breast, meat and skin with breading$|auto
ff_kfc_crispy_thigh|KFC Extra Crispy (hot and crispy) chicken thigh|ہاٹ اینڈ کرسپی تھائی|fast_food|^KFC, Fried Chicken, EXTRA CRISPY, Thigh, meat and skin with breading$|auto
ff_kfc_crispy_drumstick|KFC Extra Crispy (hot and crispy) drumstick|ہاٹ اینڈ کرسپی ڈرم اسٹک|fast_food|^KFC, Fried Chicken, EXTRA CRISPY, Drumstick, meat and skin with breading$|auto
ff_kfc_crispy_wing|KFC Extra Crispy (hot wing)|ہاٹ ونگ|fast_food|^KFC, Fried Chicken, EXTRA CRISPY, Wing, meat and skin with breading$|auto
ff_kfc_strips|KFC Crispy Chicken Strips|کے ایف سی اسٹرپس|fast_food|^KFC, Crispy Chicken Strips$|auto
ff_kfc_popcorn|KFC Popcorn Chicken|پاپ کارن چکن|fast_food|^KFC, Popcorn Chicken$|usda:10 pieces
ff_kfc_coleslaw|KFC Coleslaw|کے ایف سی کول سلا|fast_food|^KFC, Coleslaw$|auto
ff_kfc_biscuit|KFC Biscuit|کے ایف سی بسکٹ|fast_food|^KFC, biscuit$|auto
ff_popeyes_strips|Popeyes Spicy Chicken Strips|پوپائز اسٹرپس|fast_food|^POPEYES, Spicy Chicken Strips|auto
ff_popeyes_breast|Popeyes fried chicken breast|پوپائز چکن بریسٹ|fast_food|^POPEYES, Fried Chicken, Mild, Breast, meat and skin with breading$|auto
ff_popeyes_thigh|Popeyes fried chicken thigh|پوپائز چکن تھائی|fast_food|^POPEYES, Fried Chicken, Mild, Thigh, meat and skin with breading$|auto
ff_popeyes_drumstick|Popeyes fried chicken drumstick|پوپائز ڈرم اسٹک|fast_food|^POPEYES, Fried Chicken, Mild, Drumstick, meat and skin with breading$|auto
ff_popeyes_wing|Popeyes fried chicken wing|پوپائز ونگ|fast_food|^POPEYES, Fried Chicken, Mild, Wing, meat and skin with breading$|auto
ff_bk_whopper|Burger King Whopper|وہوپر|fast_food|^BURGER KING, WHOPPER, no cheese$|auto
ff_bk_whopper_cheese|Burger King Whopper with cheese|وہوپر چیز|fast_food|^BURGER KING, WHOPPER, with cheese$|auto
ff_bk_double_whopper|Burger King Double Whopper|ڈبل وہوپر|fast_food|^BURGER KING, DOUBLE WHOPPER, no cheese$|auto
ff_bk_hamburger|Burger King Hamburger|برگر کنگ ہیمبرگر|fast_food|^BURGER KING, Hamburger$|auto
ff_bk_cheeseburger|Burger King Cheeseburger|برگر کنگ چیز برگر|fast_food|^BURGER KING, Cheeseburger$|auto
ff_bk_chicken_sandwich|Burger King Original Chicken Sandwich|برگر کنگ چکن سینڈوچ|fast_food|^BURGER KING, Original Chicken Sandwich$|auto
ff_bk_fish_sandwich|Burger King fish sandwich|برگر کنگ فش سینڈوچ|fast_food|^BURGER KING, Premium Fish Sandwich$|auto
ff_bk_chicken_strips|Burger King Chicken Strips|برگر کنگ چکن اسٹرپس|fast_food|^BURGER KING, Chicken Strips$|auto
ff_bk_fries|Burger King French Fries|برگر کنگ فرائز|fast_food|^BURGER KING, french fries$|auto
ff_bk_onion_rings|Burger King Onion Rings|اونین رنگز|fast_food|^BURGER KING, Onion Rings$|auto
ff_bk_vanilla_shake|Burger King Vanilla Shake|ونیلا شیک|beverages|^BURGER KING, Vanilla Shake$|auto
ff_wendys_classic_single|Wendy's Classic Single (no cheese)|وینڈیز برگر|fast_food|^WENDY'S, CLASSIC SINGLE Hamburger, no cheese$|auto
ff_wendys_nuggets|Wendy's Chicken Nuggets|وینڈیز نگٹس|fast_food|^WENDY'S, Chicken Nuggets$|usda:5 pieces
ff_wendys_fries|Wendy's French Fries|وینڈیز فرائز|fast_food|^WENDY'S, french fries$|auto
ff_wendys_frosty|Wendy's Frosty|فروسٹی|sweets|^WENDY'S, Frosty Dairy Dessert$|usda:1 small
ff_wendys_grilled_chicken|Wendy's Grilled Chicken Sandwich|گرلڈ چکن سینڈوچ|fast_food|^WENDY'S, Ultimate Chicken Grill Sandwich$|auto
ff_wendys_homestyle_chicken|Wendy's Homestyle Chicken Fillet Sandwich|ہوم اسٹائل چکن سینڈوچ|fast_food|^WENDY'S, Homestyle Chicken Fillet Sandwich$|auto
ff_pizzahut_pan_cheese|Pizza Hut cheese pizza, pan crust|پیزا ہٹ پین پیزا|fast_food|^PIZZA HUT 14" Cheese Pizza, Pan Crust$|usda:slice
ff_pizzahut_handtossed_cheese|Pizza Hut cheese pizza, hand-tossed|پیزا ہٹ پیزا|fast_food|^PIZZA HUT 14" Cheese Pizza, Hand-Tossed Crust$|usda:slice
ff_pizzahut_thin_cheese|Pizza Hut cheese pizza, thin 'n crispy|پیزا ہٹ تھن کرسٹ|fast_food|^PIZZA HUT 14" Cheese Pizza, THIN 'N CRISPY Crust$|usda:slice
ff_pizzahut_stuffed_cheese|Pizza Hut cheese pizza, stuffed crust|اسٹفڈ کرسٹ پیزا|fast_food|^PIZZA HUT 14" Cheese Pizza, Stuffed Crust$|usda:slice
ff_pizzahut_super_supreme|Pizza Hut Super Supreme pizza|سپر سپریم پیزا|fast_food|^PIZZA HUT 14" Super Supreme Pizza, Hand-Tossed Crust$|usda:slice
ff_pizzahut_breadstick|Pizza Hut garlic breadstick|بریڈ اسٹک|fast_food|^PIZZA HUT, breadstick, parmesan garlic$|auto
ff_dominos_handtossed_cheese|Domino's cheese pizza, hand-tossed|ڈومینوز پیزا|fast_food|^DOMINO'S 14" Cheese Pizza, Classic Hand-Tossed Crust$|usda:slice
ff_dominos_thin_cheese|Domino's cheese pizza, crunchy thin crust|ڈومینوز تھن کرسٹ|fast_food|^DOMINO'S 14" Cheese Pizza, Crunchy Thin Crust$|usda:slice
ff_dominos_deep_dish|Domino's cheese pizza, deep dish|ڈومینوز ڈیپ ڈش|fast_food|^DOMINO'S 14" Cheese Pizza, Ultimate Deep Dish Crust$|usda:slice
ff_dominos_extravaganzza|Domino's ExtravaganZZa pizza|ایکسٹرا وگنزا پیزا|fast_food|^DOMINO'S 14" EXTRAVAGANZZA FEAST Pizza|usda:slice
ff_papajohns_cheese|Papa John's cheese pizza, original crust|پاپا جانز پیزا|fast_food|^PAPA JOHN'S 14" Cheese Pizza, Original Crust$|usda:slice
ff_papajohns_thin|Papa John's cheese pizza, thin crust|پاپا جانز تھن کرسٹ|fast_food|^PAPA JOHN'S 14" Cheese Pizza, Thin Crust$|usda:slice
ff_subway_chicken|Subway oven-roasted chicken sub (6 inch)|سب وے چکن|fast_food|^SUBWAY, oven roasted chicken sub on white bread|usda:6 inch
ff_subway_tuna|Subway tuna sub (6 inch)|سب وے ٹونا|fast_food|^SUBWAY, tuna sub on white bread|usda:6 inch
ff_subway_turkey|Subway turkey breast sub (6 inch)|سب وے ٹرکی|fast_food|^SUBWAY, turkey breast sub on white bread|usda:6 inch
ff_subway_roast_beef|Subway roast beef sub (6 inch)|سب وے روسٹ بیف|fast_food|^SUBWAY, roast beef sub on white bread|usda:6 inch
ff_subway_steak_cheese|Subway steak and cheese sub (6 inch)|سب وے اسٹیک|fast_food|^SUBWAY, steak & cheese sub on white bread|usda:6 inch
ff_subway_sweet_onion_chicken|Subway sweet onion chicken teriyaki sub (6 inch)|سب وے ٹیریاکی|fast_food|^SUBWAY, sweet onion chicken teriyaki sub|usda:6 inch
ff_tacobell_nachos|Taco Bell Nachos|ٹاکو بیل ناچوز|fast_food|^TACO BELL, Nachos$|auto
ff_tacobell_bean_burrito|Taco Bell Bean Burrito|بین بریٹو|fast_food|^TACO BELL, Bean Burrito$|auto
ff_tacobell_chicken_taco|Taco Bell soft taco with chicken|چکن ٹاکو|fast_food|^TACO BELL, Soft Taco with chicken|auto
# ---------- Poultry, more cuts and cooked forms ----------
chicken_drumstick_raw|Chicken drumstick, raw (meat and skin)|چکن ڈرم اسٹک (کچی)|meat|^Chicken, broilers or fryers, drumstick, meat and skin, raw$|usda:drumstick
chicken_drumstick_roasted|Chicken drumstick, roasted (meat and skin)|بھنی ڈرم اسٹک|meat|^Chicken, broilers or fryers, drumstick, meat and skin, cooked, roasted$|usda:drumstick
chicken_drumstick_meat|Chicken drumstick, stewed, skinless|ڈرم اسٹک بغیر کھال|meat|^Chicken, broilers or fryers, drumstick, meat only, cooked, stewed$|usda:drumstick
chicken_wing_raw|Chicken wing, raw|چکن ونگ (کچا)|meat|^Chicken, broilers or fryers, wing, meat and skin, raw$|1 wing=49
chicken_wing_roasted|Chicken wing, roasted|بھنا چکن ونگ|meat|^Chicken, broilers or fryers, wing, meat and skin, cooked, roasted$|1 wing=34
chicken_thigh_roasted|Chicken thigh, roasted (meat and skin)|بھنی چکن تھائی|meat|^Chicken, broilers or fryers, thigh, meat and skin, cooked, roasted$|usda:thigh
chicken_thigh_meat_roasted|Chicken thigh, roasted, skinless|چکن تھائی بغیر کھال|meat|^Chicken, broilers or fryers, thigh, meat only, cooked, roasted$|usda:thigh
chicken_breast_skin_roasted|Chicken breast with skin, roasted|کھال والا چکن بریسٹ|meat|^Chicken, broilers or fryers, breast, meat and skin, cooked, roasted$|1/2 breast, bone removed=98
chicken_breast_fried_batter|Chicken breast, batter-fried|فرائیڈ چکن بریسٹ|meat|^Chicken, broilers or fryers, breast, meat and skin, cooked, fried, batter$|1/2 breast, bone removed=140
chicken_drumstick_fried_batter|Chicken drumstick, batter-fried|فرائیڈ ڈرم اسٹک|meat|^Chicken, broilers or fryers, drumstick, meat and skin, cooked, fried, batter$|usda:drumstick
chicken_wing_fried_batter|Chicken wing, batter-fried|فرائیڈ ونگ|meat|^Chicken, broilers or fryers, wing, meat and skin, cooked, fried, batter$|usda:wing
chicken_stewed|Chicken, boiled/stewed (meat only)|ابلا چکن|meat|^Chicken, broilers or fryers, meat only, cooked, stewed$|1 cup=140
chicken_roasted_whole|Chicken, roasted (meat only)|روسٹ چکن|meat|^Chicken, broilers or fryers, meat only, cooked, roasted$|1 cup=140
chicken_skin|Chicken skin, roasted|چکن کی کھال|meat|^Chicken, broilers or fryers, skin only, cooked, roasted$|100 g=100
chicken_mince_cooked|Chicken mince, cooked|پکا چکن قیمہ|meat|^Chicken, ground, crumbles, cooked, pan-browned$|1 cup=135
chicken_giblets|Chicken giblets (heart, gizzard, liver), cooked|چکن پوٹا کلیجی|meat|^Chicken, broilers or fryers, giblets, cooked, simmered$|100 g=100
chicken_liver_cooked|Chicken liver, cooked|پکی چکن کلیجی|meat|^Chicken, liver, all classes, cooked, simmered$|100 g=100
chicken_feet|Chicken feet (paye), boiled|مرغی کے پائے|meat|^Chicken, feet, boiled$|100 g=100
turkey_roasted|Turkey, roasted (meat only)|روسٹ ٹرکی|meat|^Turkey, whole, meat only, cooked, roasted$|100 g=100
# ---------- Beef, mutton, lamb: cooked forms ----------
beef_mince_cooked_20|Beef mince (80% lean), cooked|پکا بیف قیمہ|meat|^Beef, ground, 80% lean meat / 20% fat, crumbles, cooked, pan-browned$|1 cup=120
beef_mince_cooked_10|Beef mince (90% lean), cooked|پکا لین بیف قیمہ|meat|^Beef, ground, 90% lean meat / 10% fat, crumbles, cooked, pan-browned$|1 cup=120
beef_steak_sirloin|Beef sirloin steak, grilled|سرلوئن اسٹیک|meat|^Beef, top sirloin, steak, separable lean and fat, trimmed to 1/8" fat, all grades, cooked, broiled$|100 g=100
beef_steak_ribeye|Beef ribeye steak, grilled|رب آئی اسٹیک|meat|^Beef, rib eye, small end \(ribs 10-12\), separable lean and fat, trimmed to 0" fat, all grades, cooked, broiled$|100 g=100
beef_stew_meat|Beef stew meat (boti), cooked|پکا بیف بوٹی|meat|^Beef, chuck, under blade pot roast, boneless, separable lean and fat, trimmed to 0" fat, all grades, cooked, braised$|100 g=100
beef_kidney|Beef kidney (gurda), raw|گردے|meat|^Beef, variety meats and by-products, kidneys, raw$|100 g=100
beef_heart|Beef heart, raw|بیف دل|meat|^Beef, variety meats and by-products, heart, raw$|100 g=100
beef_liver_cooked|Beef liver (kaleji), fried|فرائیڈ کلیجی|meat|^Beef, variety meats and by-products, liver, cooked, pan-fried$|100 g=100
beef_tallow|Beef fat (charbi)|چربی|fats|^Fat, beef tallow$|1 tbsp=13
lamb_leg_roasted|Lamb leg, roasted|بھنی ران|meat|^Lamb, leg, shank half, separable lean and fat, trimmed to 1/4" fat, choice, cooked, roasted$|100 g=100
lamb_shoulder_braised|Lamb shoulder, braised (karahi/handi meat)|دستی گوشت|meat|^Lamb, shoulder, arm, separable lean and fat, trimmed to 1/4" fat, choice, cooked, braised$|100 g=100
lamb_rib_roasted|Lamb ribs (chaanp), roasted|بھنی چانپ|meat|^Lamb, rib, separable lean and fat, trimmed to 1/4" fat, choice, cooked, roasted$|100 g=100
lamb_mince_cooked|Lamb mince, cooked|پکا مٹن قیمہ|meat|^Lamb, ground, cooked, broiled$|100 g=100
lamb_brain|Lamb brain (maghaz), cooked|مغز|meat|^Lamb, variety meats and by-products, brain, cooked, braised$|100 g=100
lamb_heart|Lamb heart|بکرے کا دل|meat|^Lamb, variety meats and by-products, heart, raw$|100 g=100
lamb_tongue|Lamb tongue|زبان|meat|^Lamb, variety meats and by-products, tongue, raw$|100 g=100
lamb_liver_fried|Lamb liver (kaleji), fried|بکرے کی کلیجی|meat|^Lamb, variety meats and by-products, liver, cooked, pan-fried$|100 g=100
lamb_kidney_cooked|Lamb kidney (gurda), braised|پکے گردے|meat|^Lamb, variety meats and by-products, kidneys, cooked, braised$|100 g=100
rabbit|Rabbit meat, cooked|خرگوش|meat|^Game meat, rabbit, domesticated, composite of cuts, cooked, stewed$|100 g=100
# ---------- Fish and seafood ----------
fish_tuna_fresh|Tuna, fresh, cooked|تازہ ٹونا|fish|^Fish, tuna, yellowfin, fresh, cooked, dry heat$|100 g=100
fish_kingfish|King mackerel, cooked|کنگ فش|fish|^Fish, mackerel, king, cooked, dry heat$|100 g=100
fish_kingfish_raw|King mackerel, raw|کنگ فش (کچی)|fish|^Fish, mackerel, king, raw$|100 g=100
fish_spanish_mackerel|Spanish mackerel (surmai family), cooked|سرمئی|fish|^Fish, mackerel, spanish, cooked, dry heat$|100 g=100
fish_pomfret_cooked|Butterfish (pomfret), cooked|پکی پاپلیٹ|fish|^Fish, butterfish, cooked, dry heat$|100 g=100
fish_grouper|Grouper (hamour), cooked|ہامور|fish|^Fish, grouper, mixed species, cooked, dry heat$|100 g=100
fish_sea_bass|Sea bass, cooked|سی باس|fish|^Fish, sea bass, mixed species, cooked, dry heat$|100 g=100
fish_mullet|Mullet (boi), cooked|بوئی مچھلی|fish|^Fish, mullet, striped, cooked, dry heat$|100 g=100
fish_croaker|Croaker (sua), raw|سوا مچھلی|fish|^Fish, croaker, atlantic, raw$|100 g=100
fish_sole|Sole / flounder, cooked|سول مچھلی|fish|^Fish, flatfish \(flounder and sole species\), cooked, dry heat$|100 g=100
fish_haddock|Haddock, cooked|ہیڈاک|fish|^Fish, haddock, cooked, dry heat$|100 g=100
fish_anchovy|Anchovy, raw|اینچووی|fish|^Fish, anchovy, european, raw$|100 g=100
fish_herring|Herring, cooked|ہیرنگ|fish|^Fish, herring, Atlantic, cooked, dry heat$|100 g=100
fish_salmon_canned|Salmon, canned|ڈبے کا سالمن|fish|^Fish, salmon, pink, canned, drained solids$|100 g=100
fish_trout_cooked|Trout, cooked|پکی ٹراؤٹ|fish|^Fish, trout, rainbow, farmed, cooked, dry heat$|100 g=100
fish_tilapia_cooked|Tilapia, cooked|پکی تلاپیا|fish|^Fish, tilapia, cooked, dry heat$|100 g=100
fish_catfish_fried|Catfish (singhara/khagga), breaded and fried|فرائیڈ سنگھاڑا مچھلی|fish|^Fish, catfish, channel, cooked, breaded and fried$|100 g=100
fish_sticks|Fish fingers, frozen, heated|فش فنگرز|fish|^Fish, fish sticks, frozen, prepared$|usda:stick
shrimp_canned|Shrimp, canned|ڈبے کے جھینگے|fish|^Crustaceans, shrimp, mixed species, canned$|100 g=100
mussels|Mussels, cooked|سیپیاں|fish|^Mollusks, mussel, blue, cooked, moist heat$|100 g=100
octopus|Octopus, cooked|آکٹوپس|fish|^Mollusks, octopus, common, cooked, moist heat$|100 g=100
# ---------- Dairy and eggs ----------
yogurt_greek|Greek yogurt, plain|یونانی دہی|dairy|^Yogurt, Greek, plain, whole milk$|1 cup=245
yogurt_greek_nonfat|Greek yogurt, plain, low-fat|یونانی دہی (بغیر چکنائی)|dairy|^Yogurt, Greek, plain, lowfat$|1 cup=245
yogurt_fruit|Fruit yogurt|فروٹ دہی|dairy|^Yogurt, fruit, low fat,9 g protein/8 oz$|1 cup=245
milk_chocolate|Chocolate milk|چاکلیٹ دودھ|dairy|^Milk, chocolate, fluid, commercial, whole|1 cup=250
cream_whipped|Whipped cream (aerosol)|وہپڈ کریم|dairy|^Cream, whipped, cream topping, pressurized$|1 tbsp=3
sour_cream|Sour cream|کھٹی کریم|dairy|^Cream, sour, cultured$|1 tbsp=12
cheese_parmesan|Parmesan cheese, grated|پارمیزان|dairy|^Cheese, parmesan, grated$|1 tbsp=5
cheese_feta|Feta cheese|فیٹا چیز|dairy|^Cheese, feta$|1 oz=28
cheese_ricotta|Ricotta cheese|ریکوٹا|dairy|^Cheese, ricotta, whole milk$|1/2 cup=124
cheese_swiss|Swiss cheese|سوئس چیز|dairy|^Cheese, swiss$|1 slice=28
cheese_gouda|Gouda cheese|گوڈا چیز|dairy|^Cheese, gouda$|1 slice=28
cheese_lowfat_cottage|Low-fat cottage cheese|کم چکنائی کاٹیج چیز|dairy|^Cheese, cottage, lowfat, 2% milkfat$|1/2 cup=113
cheese_spread|Cheese spread|چیز اسپریڈ|dairy|^Cheese spread, pasteurized process, American$|1 tbsp=16
ice_cream_chocolate_sr|Chocolate ice cream|چاکلیٹ آئس کریم|sweets|^Ice creams, chocolate$|1/2 cup=66
ice_cream_strawberry|Strawberry ice cream|اسٹرابیری آئس کریم|sweets|^Ice creams, strawberry$|1/2 cup=66
ice_cream_light|Ice milk / light ice cream|لائٹ آئس کریم|sweets|^Ice creams, vanilla, light$|1/2 cup=66
egg_omelette_plain|Plain omelette|سادہ آملیٹ|eggs|^Egg, whole, cooked, omelet$|1 large egg omelette=61
egg_quail|Quail egg|بٹیر کا انڈا|eggs|^Egg, quail, whole, fresh, raw$|1 egg=9
egg_goose|Goose egg|ہنس کا انڈا|eggs|^Egg, goose, whole, fresh, raw$|1 egg=144
# ---------- Fruits ----------
grapefruit|Grapefruit (chakotra)|چکوترا|fruits|^Grapefruit, raw, pink and red, all areas$|1/2 fruit=123
pomelo|Pomelo|پومیلو|fruits|^Pummelo, raw$|1 cup=190
lime|Lime|لیموں (سبز)|fruits|^Limes, raw$|1 lime=67
lime_juice|Lime juice|لیموں کا رس|beverages|^Lime juice, raw$|1 tbsp=15
jujube|Jujube (ber)|بیر|fruits|^Jujube, raw$|100 g=100
starfruit|Starfruit (kamrakh)|کمرخ|fruits|^Carambola, \(starfruit\), raw$|1 fruit=91
passion_fruit|Passion fruit|پیشن فروٹ|fruits|^Passion-fruit, \(granadilla\), purple, raw$|1 fruit=18
quince|Quince (bihi)|بہی|fruits|^Quinces, raw$|1 fruit=92
raspberries|Raspberries|رس بھری|fruits|^Raspberries, raw$|1 cup=123
blackberries|Blackberries|بلیک بیری|fruits|^Blackberries, raw$|1 cup=144
cranberries_dried|Dried cranberries|خشک کرین بیری|dried_fruit|^Cranberries, dried, sweetened|1/4 cup=40
honeydew|Honeydew melon|ہنی ڈیو خربوزہ|fruits|^Melons, honeydew, raw$|1 cup, diced=170
mango_dried|Dried mango|خشک آم|dried_fruit|^Mango, dried, sweetened$|1/4 cup=40
apple_dried|Dried apple|خشک سیب|dried_fruit|^Apples, dried, sulfured, uncooked$|1/4 cup=22
peach_dried|Dried peach (aaru)|خشک آڑو|dried_fruit|^Peaches, dried, sulfured, uncooked$|1/4 cup=40
pear_asian|Asian pear (nashpati)|ناشپاتی|fruits|^Pears, asian, raw$|1 fruit=122
tangerine_juice|Kinnow / tangerine juice, fresh|کینو کا رس|beverages|^Tangerine juice, raw$|1 cup=247
pineapple_juice|Pineapple juice|انناس کا رس|beverages|^Pineapple juice, canned or bottled, unsweetened, without added ascorbic acid$|1 cup=250
grape_juice|Grape juice|انگور کا رس|beverages|^Grape juice, canned or bottled, unsweetened, without added ascorbic acid$|1 cup=253
pomegranate_juice|Pomegranate juice|انار کا رس|beverages|^Pomegranate juice, bottled$|1 cup=249
guava_nectar|Guava nectar|امرود کا جوس|beverages|^Guava nectar, canned|1 cup=251
apricot_nectar|Apricot nectar|خوبانی کا جوس|beverages|^Apricot nectar, canned|1 cup=251
peach_nectar|Peach nectar|آڑو کا جوس|beverages|^Peach nectar, canned|1 cup=249
fruit_cocktail|Fruit cocktail, canned in syrup|فروٹ کاکٹیل|fruits|^Fruit cocktail, \(peach and pineapple and pear and grape and cherry\), canned, heavy syrup, solids and liquids$|1/2 cup=124
peaches_canned|Peaches, canned in syrup|ڈبے کے آڑو|fruits|^Peaches, canned, heavy syrup pack, solids and liquids$|1/2 cup=131
pineapple_canned|Pineapple, canned in syrup|ڈبے کا انناس|fruits|^Pineapple, canned, heavy syrup pack, solids and liquids$|1/2 cup=127
cherries_maraschino|Glacé (maraschino) cherries|چیری (مربہ)|sweets|^Cherries, sweet, canned, extra heavy syrup pack|1 tbsp=15
plantain_cooked|Plantain (green banana), cooked|کچا کیلا پکا|vegetables|^Plantains, green, boiled$|1 cup=154
coconut_milk|Coconut milk (canned)|ناریل کا دودھ|dairy|^Nuts, coconut milk, canned \(liquid expressed from grated meat and water\)$|1/4 cup=56
coconut_desiccated|Desiccated coconut, sweetened|کھوپرا (میٹھا)|nuts|^Nuts, coconut meat, dried \(desiccated\), sweetened, flaked, packaged$|1 tbsp=5
apricot_canned|Apricot (khubani), canned in syrup|ڈبے کی خوبانی|fruits|^Apricots, canned, heavy syrup pack, with skin, solids and liquids$|1/2 cup=129
# ---------- Vegetables: cooked forms and more kinds ----------
cabbage_cooked|Cabbage (band gobhi), boiled|ابلی بند گوبھی|vegetables|^Cabbage, cooked, boiled, drained, without salt$|1 cup=150
cabbage_red|Red cabbage|لال بند گوبھی|vegetables|^Cabbage, red, raw$|1 cup, chopped=89
cauliflower_cooked|Cauliflower (phool gobhi), boiled|ابلی پھول گوبھی|vegetables|^Cauliflower, cooked, boiled, drained, without salt$|1 cup=124
carrot_cooked|Carrot, boiled|ابلی گاجر|vegetables|^Carrots, cooked, boiled, drained, without salt$|1 cup=156
peas_cooked|Green peas (matar), boiled|ابلے مٹر|vegetables|^Peas, green, cooked, boiled, drained, without salt$|1 cup=160
okra_cooked|Okra (bhindi), boiled|ابلی بھنڈی|vegetables|^Okra, cooked, boiled, drained, without salt$|1 cup=160
eggplant_cooked|Brinjal (baingan), boiled|ابلا بینگن|vegetables|^Eggplant, cooked, boiled, drained, without salt$|1 cup=99
beetroot_cooked|Beetroot (chukandar), boiled|ابلا چقندر|vegetables|^Beets, cooked, boiled, drained$|1 cup=170
turnip_cooked|Turnip (shaljam), boiled|ابلے شلجم|vegetables|^Turnips, cooked, boiled, drained, without salt$|1 cup=156
green_beans_cooked|Green beans, boiled|ابلی پھلیاں|vegetables|^Beans, snap, green, cooked, boiled, drained, without salt$|1 cup=125
broccoli_cooked|Broccoli, boiled|ابلی بروکلی|vegetables|^Broccoli, cooked, boiled, drained, without salt$|1 cup=156
mushroom_cooked|Mushrooms, cooked|پکے مشروم|vegetables|^Mushrooms, white, cooked, boiled, drained, without salt$|1 cup=156
potato_baked|Potato, baked with skin|بیکڈ آلو|vegetables|^Potatoes, baked, flesh and skin, without salt$|1 medium=173
capsicum_red|Red bell pepper|لال شملہ مرچ|vegetables|^Peppers, sweet, red, raw$|1 medium=119
capsicum_yellow|Yellow bell pepper|پیلی شملہ مرچ|vegetables|^Peppers, sweet, yellow, raw$|1 large=186
jalapeno|Jalapeño pepper|ہالاپینو|vegetables|^Peppers, jalapeno, raw$|1 pepper=14
tomato_cooked|Tomato, cooked|پکا ٹماٹر|vegetables|^Tomatoes, red, ripe, cooked$|1 cup=240
kale|Kale|کیل|vegetables|^Kale, raw$|1 cup=21
asparagus|Asparagus|ایسپیرگس|vegetables|^Asparagus, raw$|1 cup=134
bean_sprouts|Mung bean sprouts|مونگ کے انکر|vegetables|^Mung beans, mature seeds, sprouted, raw$|1 cup=104
snow_peas|Snow peas|میٹھے مٹر کی پھلیاں|vegetables|^Peas, edible-podded, raw$|1 cup=98
parsley|Parsley|اجمود|herbs|^Parsley, fresh$|1 tbsp=4
dill|Dill (soya)|سویا|herbs|^Dill weed, fresh$|5 sprigs=1
basil|Basil (niazbo)|نیاز بو|herbs|^Basil, fresh$|5 leaves=2.5
lemongrass|Lemongrass|لیمن گراس|herbs|^Lemon grass \(citronella\), raw$|1 tbsp=5
yam|Yam (ratalu)|رتالو|vegetables|^Yam, raw$|1 cup=150
cassava|Cassava (tapioca root)|کساوا|vegetables|^Cassava, raw$|1 cup=206
taro_cooked|Arvi (taro), cooked|پکی اروی|vegetables|^Taro, cooked, without salt$|1 cup=132
bamboo_shoots|Bamboo shoots|بانس کی کونپلیں|vegetables|^Bamboo shoots, canned, drained solids$|1 cup=131
pickled_cucumber|Pickled cucumber (gherkin)|کھیرے کا اچار|condiments|^Pickles, cucumber, dill or kosher dill$|1 spear=35
garlic_powder|Garlic powder|لہسن پاؤڈر|spices|^Spices, garlic powder$|1 tsp=3.1
onion_powder|Onion powder|پیاز پاؤڈر|spices|^Spices, onion powder$|1 tsp=2.4
paprika|Paprika|پیپریکا|spices|^Spices, paprika$|1 tsp=2.3
oregano|Oregano, dried|اوریگانو|spices|^Spices, oregano, dried$|1 tsp=1
thyme|Thyme, dried|تھائم|spices|^Spices, thyme, dried$|1 tsp=1
mint_dried|Dried mint|خشک پودینہ|spices|^Spearmint, dried$|1 tbsp=1.6
allspice|Allspice|کباب چینی|spices|^Spices, allspice, ground$|1 tsp=1.9
# ---------- Legumes ----------
pigeon_peas|Split pigeon peas (arhar / toor daal), raw|ارہر کی دال|pulses|^Pigeon peas \(red gram\), mature seeds, raw$|1/2 cup=103
pigeon_peas_cooked|Pigeon peas (arhar), boiled|ابلی ارہر|pulses|^Pigeon peas \(red gram\), mature seeds, cooked, boiled, without salt$|1 cup=168
moth_beans|Moth beans (moth), raw|موٹھ|pulses|^Mothbeans, mature seeds, raw$|1/2 cup=98
split_peas_cooked|Split peas, boiled|ابلے سوکھے مٹر|pulses|^Peas, split, mature seeds, cooked, boiled, without salt$|1 cup=196
fava_beans|Broad beans (bakla), boiled|باقلا|pulses|^Broadbeans \(fava beans\), mature seeds, cooked, boiled, without salt$|1 cup=170
white_beans|White beans, boiled|سفید پھلیاں|pulses|^Beans, white, mature seeds, cooked, boiled, without salt$|1 cup=179
black_beans|Black beans, boiled|کالی پھلیاں|pulses|^Beans, black, mature seeds, cooked, boiled, without salt$|1 cup=172
baked_beans|Baked beans, canned|بیکڈ بینز|pulses|^Beans, baked, canned, plain or vegetarian$|1/2 cup=127
soy_chunks|Soy chunks (textured soy protein), dry; defatted soy flour values|سویا چنکس|pulses|^Soy flour, defatted$|1/4 cup=25
lentils_green_raw|Brown/green lentils, raw|سبز مسور|pulses|^Lentils, raw$|1/2 cup=96
# ---------- Nuts and seeds ----------
hazelnuts|Hazelnuts (findaq)|فندق|nuts|^Nuts, hazelnuts or filberts$|10 nuts=14
macadamia|Macadamia nuts|میکاڈیمیا|nuts|^Nuts, macadamia nuts, raw$|10 nuts=13
pecans|Pecans|پیکن|nuts|^Nuts, pecans$|10 halves=14
brazil_nuts|Brazil nuts|برازیل نٹ|nuts|^Nuts, brazilnuts, dried, unblanched$|1 nut=5
almonds_roasted|Almonds, dry-roasted|بھنے بادام|nuts|^Nuts, almonds, dry roasted, without salt added$|10 almonds=12
cashews_roasted|Cashews, roasted|بھنے کاجو|nuts|^Nuts, cashew nuts, dry roasted, without salt added$|10 nuts=16
pistachios_roasted|Pistachios, roasted, salted|نمکین پستے|nuts|^Nuts, pistachio nuts, dry roasted, with salt added$|10 nuts=7
mixed_nuts|Mixed nuts, roasted|مکس میوہ|nuts|^Nuts, mixed nuts, dry roasted, with peanuts, without salt added$|1 oz=28
almond_butter|Almond butter|بادام کا مکھن|nuts|^Nuts, almond butter, plain, without salt added$|1 tbsp=16
oil_sesame|Sesame oil (til ka tel)|تل کا تیل|fats|^Oil, sesame, salad or cooking$|1 tbsp=13.6
oil_palm|Palm oil|پام آئل|fats|^Oil, palm$|1 tbsp=13.6
oil_soybean|Soybean oil|سویا بین آئل|fats|^Oil, soybean, salad or cooking$|1 tbsp=13.6
oil_peanut|Peanut oil|مونگ پھلی کا تیل|fats|^Oil, peanut, salad or cooking$|1 tbsp=13.5
oil_rice_bran|Rice bran oil|رائس بران آئل|fats|^Oil, rice bran$|1 tbsp=13.6
oil_cottonseed|Cottonseed oil (binola)|بنولہ تیل|fats|^Oil, cottonseed, salad or cooking$|1 tbsp=13.6
# ---------- Grains and bakery ----------
rice_parboiled_cooked|Sella (parboiled) rice, cooked|سیلا چاول|grains|^Rice, white, long-grain, parboiled, enriched, cooked$|1 cup=158
quinoa_cooked|Quinoa, cooked|کینوا|grains|^Quinoa, cooked$|1 cup=185
couscous_cooked|Couscous, cooked|کُسکُس|grains|^Couscous, cooked$|1 cup=157
buckwheat|Buckwheat (kuttu), raw|کٹو|grains|^Buckwheat$|1/2 cup=85
wheat_bran|Wheat bran (choker)|چوکر|grains|^Wheat bran, crude$|1 tbsp=4
oat_bran|Oat bran|جئی کا چوکر|grains|^Oat bran, raw$|1 tbsp=6
wheat_germ|Wheat germ|گندم کا جرثومہ|grains|^Wheat germ, crude$|1 tbsp=7
semolina_cooked|Semolina porridge made with water (cream of wheat)|سوجی دلیہ|grains|^Cereals, CREAM OF WHEAT, regular \(10 minute\), cooked with water, without salt$|1 cup=239
granola|Granola|گرینولا|grains|^Cereals ready-to-eat, granola, homemade$|1/2 cup=61
tortilla_flour|Flour tortilla (wrap)|ٹورٹیا|bakery|^Tortillas, ready-to-bake or -fry, flour, refrigerated$|1 tortilla=49
tortilla_corn|Corn tortilla|مکئی ٹورٹیا|bakery|^Tortillas, ready-to-bake or -fry, corn$|1 tortilla=26
bread_multigrain|Multigrain bread|ملٹی گرین بریڈ|bakery|^Bread, multi-grain \(includes whole-grain\)$|1 slice=26
bread_rye|Rye bread|رائی بریڈ|bakery|^Bread, rye$|1 slice=32
bread_french|French bread (baguette)|فرنچ بریڈ|bakery|^Bread, french or vienna \(includes sourdough\)$|1 slice=25
bread_milk|Milk bread / sweet bun|میٹھا بن|bakery|^Rolls, dinner, sweet$|1 roll=28
bread_raisin|Raisin bread|کشمش بریڈ|bakery|^Bread, raisin, enriched$|1 slice=26
bread_crumbs|Breadcrumbs|بریڈ کرمبز|bakery|^Bread, crumbs, dry, grated, plain$|1 tbsp=7
rusk|Melba toast (plain dry toast, like an unsweetened rusk)|میلبا ٹوسٹ|bakery|^Crackers, melba toast, plain$|1 rusk=10
crackers_cream|Snack crackers|کریم کریکر|snacks|^Crackers, standard snack-type, regular$|1 cracker=3
croutons|Croutons|کروٹونز|bakery|^Croutons, plain$|1/2 cup=15
"""


def parse() -> list[dict]:
    out = []
    for raw in CONCEPTS.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        key, en, ur, cat, pattern, portion = (p.strip() for p in line.split("|"))
        out.append(
            {"key": key, "name": en, "urdu": ur, "category": cat, "pattern": pattern, "portion": portion}
        )
    return out
