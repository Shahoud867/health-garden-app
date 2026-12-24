"""Health Garden standard recipes for Pakistani dishes.

Quantities follow common Pakistani home cooking: meat is weighed boneless and
raw, vegetables peeled. "cooked" is the weight of the finished pot. The first
block also has laboratory values (pkstudy); calibrate() compares the two so
the method's error is measured, not assumed. Methods are original text.

"""

from __future__ import annotations

# recipe key -> pkstudy row key with laboratory values for the same dish
CALIBRATION = {
    "chicken_biryani": "pk_lab_chicken_biryani",
    "chicken_karahi": "pk_lab_chicken_karahi",
    "mutton_karahi": "pk_lab_mutton_karahi",
    "beef_nihari": "pk_lab_beef_nihari",
    "beef_haleem": "pk_lab_haleem",
    "aloo_gosht": "pk_lab_potato_meat",
    "beef_pulao": "pk_lab_beef_pulao",
    "daal_mash": "pk_lab_mash_bean",
    "chanay": "pk_lab_gram_chick_pea",
    "kadhi_pakora": "pk_lab_yogurt_curry_with_pakoras",
    "beef_korma": "pk_lab_beef_korma",
    "palak": "pk_lab_spinach",
}

RECIPES = r"""
# ===== calibration dishes (laboratory values exist) =====
@ chicken_biryani | Chicken biryani | چکن بریانی | rice | dish | serves=10 | serving=1 plate | cooked=4600
rice_basmati_raw 1000, chicken_meat_raw 900, oil_vegetable 250, onion 400, tomato 400, dahi 250, potato_raw 300
ginger 30, garlic 30, green_chilli 20, salt 25, red_chilli_powder 10, turmeric 3, coriander_seed 8, cumin 5, curry_powder 15
mint_leaves 15, coriander_leaves 15, lemon_juice 20, water 1800
> Fry sliced onions in oil until golden and keep some aside. Cook the chicken with ginger-garlic, tomatoes, yogurt, potatoes and spices into a thick masala. Boil the soaked rice until nearly done and drain. Layer rice over the masala with mint, coriander, fried onion and lemon, cover tightly and steam on low heat for 15-20 minutes.

@ chicken_karahi | Chicken karahi | چکن کڑاہی | dishes | dish | serves=6 | serving=1 bowl | cooked=1500
chicken_meat_raw 1000, oil_vegetable 180, tomato 600, ginger 30, garlic 30, green_chilli 30, salt 15
red_chilli_powder 8, black_pepper 3, cumin 4, coriander_seed 5, coriander_leaves 15
> Sear the chicken in hot oil with ginger-garlic paste. Add chopped tomatoes and salt and cook on high heat, stirring, until the tomatoes melt and the oil separates. Add the spices and green chillies, cook a few minutes more and finish with ginger strips and coriander.

@ mutton_karahi | Mutton karahi | مٹن کڑاہی | dishes | dish | serves=6 | serving=1 bowl | cooked=1450
mutton_raw 1000, oil_vegetable 150, tomato 500, ginger 30, garlic 30, green_chilli 30, salt 15
red_chilli_powder 8, black_pepper 3, cumin 4, coriander_seed 5, coriander_leaves 15, water 400
> Fry the mutton in oil with ginger-garlic paste, add a little water and cook covered until tender. Add tomatoes and salt and cook on high heat until the oil separates. Add the spices and green chillies and finish with ginger and coriander.

@ beef_nihari | Beef nihari | بیف نہاری | dishes | dish | serves=8 | serving=1 bowl | cooked=2600
beef_shank 1000, oil_vegetable 200, atta_wholewheat 60, onion 150, ginger 25, garlic 25, salt 18, red_chilli_powder 10
fennel 5, curry_powder 20, ginger_powder 5, turmeric 2, water 2500
> Brown the meat in oil with fried onion, ginger-garlic and nihari spices. Add plenty of water and simmer covered on very low heat for 5-6 hours until the meat falls apart. Stir in flour mixed with water and cook 20 minutes more to thicken. Serve with ginger, green chilli, lemon and coriander.

@ beef_haleem | Haleem (beef) | حلیم | dishes | dish | serves=12 | serving=1 bowl | cooked=4800
beef_lean_raw 750, oil_vegetable 200, daliya 250, chana_dal_raw 150, masoor_raw 60, moong_raw 60, mash_raw 60, rice_basmati_raw 60
onion 250, ginger 25, garlic 25, salt 25, red_chilli_powder 12, turmeric 4, curry_powder 15, water 4000
> Soak the wheat and lentils overnight. Cook the meat with ginger-garlic and spices until tender, and boil the grains and lentils separately until very soft. Combine and cook on low heat, beating and stirring for an hour until smooth and stringy. Top with fried onion, ginger, green chilli, lemon and chaat masala.

@ aloo_gosht | Aloo gosht | آلو گوشت | dishes | dish | serves=6 | serving=1 bowl | cooked=1900
beef_raw 600, potato_raw 500, oil_vegetable 180, onion 200, tomato 200, ginger 15, garlic 15, salt 15
red_chilli_powder 8, turmeric 3, coriander_seed 5, curry_powder 5, water 900
> Fry the onion golden, add meat and ginger-garlic and brown well. Add tomatoes and spices and cook until the oil separates. Add water and simmer until the meat is nearly tender, then add potatoes and cook until soft. Finish with garam masala and coriander.

@ beef_pulao | Beef pulao (pulao gosht) | پلاؤ گوشت | rice | dish | serves=10 | serving=1 plate | cooked=3900
rice_basmati_raw 1000, beef_raw 700, oil_vegetable 200, onion 300, tomato 150, ginger 20, garlic 20, salt 25
cumin 6, black_pepper 4, cinnamon 3, cardamom 3, cloves 2, bay_leaf 1, green_chilli 15, water 2600
> Simmer the meat with onion, ginger, garlic and whole spices to make a yakhni (stock). Fry onion in oil, add the meat and tomatoes, then pour in the measured stock and bring to a boil. Add the soaked rice, cook until the water is absorbed and steam covered on low heat.

@ daal_mash | Daal mash | دال ماش | pulses | dish | serves=6 | serving=1 bowl | cooked=1150
mash_raw 400, oil_vegetable 150, onion 150, tomato 100, ginger 10, garlic 10, green_chilli 15, salt 10, red_chilli_powder 4, turmeric 2, water 1000
> Soak the washed urad daal for an hour and boil with salt and turmeric until the grains are soft but separate. Fry onion, ginger, garlic and tomato into a masala, fold in the daal and cook a few minutes. Finish with green chilli and coriander.

@ chanay | Chanay (chickpea curry) | چنے | pulses | dish | serves=6 | serving=1 bowl | cooked=1700
chana_raw 400, oil_vegetable 120, onion 200, tomato 200, ginger 10, garlic 10, salt 12, red_chilli_powder 5, turmeric 2, cumin 4, coriander_seed 4, water 1500
> Soak the chickpeas overnight and pressure-cook until tender. Fry onion golden with ginger-garlic, add tomatoes and spices and cook until the oil separates. Add the chickpeas with some cooking water and simmer until the gravy thickens.

@ kadhi_pakora | Kadhi pakora | کڑھی پکوڑا | dishes | dish | serves=6 | serving=1 bowl | cooked=1700
dahi 500, besan 150, oil_vegetable 120, onion 100, potato_raw 80, green_chilli 10, salt 12, red_chilli_powder 4, turmeric 3, cumin 3, fenugreek_seed 2, water 1000
> Whisk yogurt, part of the gram flour, turmeric and water and simmer for 40 minutes, stirring often. Make a thick batter with the remaining gram flour, onion and potato and fry small pakoras. Add the pakoras to the kadhi and finish with a tempering of cumin, fenugreek and red chillies in hot oil.

@ beef_korma | Beef korma | بیف قورمہ | dishes | dish | serves=6 | serving=1 bowl | cooked=1450
beef_raw 750, oil_vegetable 200, onion 300, dahi 200, ginger 20, garlic 20, salt 14, red_chilli_powder 8, coriander_seed 6, cardamom 2, cloves 1, cinnamon 2, almonds 20, water 500
> Fry sliced onion until deep brown, then crush it. Brown the meat with ginger-garlic and whole spices, add beaten yogurt, the crushed onion and ground spices and cook until the oil separates. Add water and simmer covered until tender, finishing with garam masala and kewra.

@ palak | Palak (spinach curry) | پالک | vegetables | dish | serves=5 | serving=1 bowl | cooked=850
spinach 1000, oil_vegetable 120, onion 100, tomato 100, garlic 15, green_chilli 10, salt 8, red_chilli_powder 3
> Wash and chop the spinach and cook it down in its own water. Fry onion and garlic in oil, add tomato and spices, then the spinach. Cook on medium heat, stirring, until the water dries and the oil shows.

# ===== dishes without laboratory values =====
@ mutton_nihari | Mutton nihari | مٹن نہاری | dishes | dish | serves=8 | serving=1 bowl | cooked=2500
mutton_raw 1000, oil_vegetable 200, atta_wholewheat 60, onion 150, ginger 25, garlic 25, salt 18, red_chilli_powder 10, fennel 5, curry_powder 20, ginger_powder 5, turmeric 2, water 2400
> Brown the mutton in oil with fried onion, ginger-garlic and nihari spices. Add water and simmer covered on very low heat for 3-4 hours. Thicken with flour mixed in water, cook 20 minutes more and serve with ginger, green chilli, lemon and coriander.

@ chicken_nihari | Chicken nihari | چکن نہاری | dishes | dish | serves=6 | serving=1 bowl | cooked=1800
chicken_meat_raw 900, oil_vegetable 150, atta_wholewheat 45, onion 120, ginger 20, garlic 20, salt 14, red_chilli_powder 8, fennel 4, curry_powder 15, ginger_powder 4, turmeric 2, water 1400
> Brown the chicken with fried onion, ginger-garlic and nihari spices, add water and simmer for about an hour. Thicken with flour mixed in water and simmer until glossy. Serve with ginger, green chilli, lemon and coriander.

@ beef_paya | Paye (beef trotters) | پائے | dishes | dish | serves=8 | serving=1 bowl | cooked=2400
beef_trotters_tripe 1200, oil_vegetable 150, onion 250, tomato 150, dahi 100, ginger 30, garlic 30, salt 20, red_chilli_powder 10, turmeric 3, coriander_seed 8, curry_powder 10, water 3500
> Clean the trotters well and boil once, discarding the water. Fry onion with ginger-garlic, add tomato, yogurt and spices, then the trotters and plenty of water. Simmer covered overnight or 6-8 hours until the gelatin dissolves into a thick gravy.

@ chicken_haleem | Chicken haleem | چکن حلیم | dishes | dish | serves=12 | serving=1 bowl | cooked=4600
chicken_meat_raw 800, oil_vegetable 200, daliya 250, chana_dal_raw 150, masoor_raw 60, moong_raw 60, mash_raw 60, rice_basmati_raw 60, onion 250, ginger 25, garlic 25, salt 25, red_chilli_powder 12, turmeric 4, curry_powder 15, water 3800
> Soak the wheat and lentils overnight and boil them until very soft. Cook the chicken with ginger-garlic and spices, shred it and combine with the grains. Cook on low heat, beating well until smooth, and top with fried onion, ginger, green chilli and lemon.

@ beef_karahi | Beef karahi | بیف کڑاہی | dishes | dish | serves=6 | serving=1 bowl | cooked=1450
beef_raw 1000, oil_vegetable 160, tomato 500, ginger 30, garlic 30, green_chilli 30, salt 15, red_chilli_powder 8, black_pepper 3, cumin 4, coriander_seed 5, coriander_leaves 15, water 600
> Fry the beef with ginger-garlic paste, add water and cook covered until tender. Add tomatoes and salt and cook on high heat until the oil separates, then the spices and green chillies. Finish with ginger strips and coriander.

@ white_karahi | Chicken white karahi | چکن وائٹ کڑاہی | dishes | dish | serves=6 | serving=1 bowl | cooked=1450
chicken_meat_raw 1000, oil_vegetable 120, butter 30, dahi 200, cream 100, ginger 25, garlic 25, green_chilli 30, salt 14, black_pepper 6, cumin 4
> Seal the chicken in oil and butter with ginger-garlic. Add beaten yogurt, salt, black pepper and cumin and cook until the chicken is done. Stir in the cream and green chillies and simmer a few minutes until thick.

@ chicken_jalfrezi | Chicken jalfrezi | چکن جلفریزی | dishes | dish | serves=5 | serving=1 bowl | cooked=1350
chicken_breast_raw 700, oil_vegetable 100, onion 200, capsicum 200, tomato 250, ginger 15, garlic 15, green_chilli 15, salt 10, red_chilli_powder 5, turmeric 2, cumin 3, soy_sauce 15, vinegar 15
> Stir-fry the chicken strips in oil with ginger-garlic until sealed. Add tomato and spices and cook to a thick masala. Toss in onion, capsicum and green chillies with soy sauce and vinegar and cook just until the vegetables are tender-crisp.

@ achari_chicken | Achari chicken | اچاری چکن | dishes | dish | serves=6 | serving=1 bowl | cooked=1450
chicken_meat_raw 1000, oil_mustard 150, onion 150, tomato 300, dahi 150, ginger 20, garlic 20, green_chilli 20, salt 14, red_chilli_powder 8, turmeric 3, fennel 4, nigella_like_poppy 3, fenugreek_seed 2, mustard_seed 3, lemon_juice 20
> Crackle the pickling seeds (fennel, nigella, fenugreek, mustard) in hot mustard oil. Add onion, ginger-garlic and chicken and brown. Add tomatoes, yogurt and spices and cook until the oil separates, finishing with stuffed green chillies and lemon.

@ chicken_handi | Chicken handi | چکن ہانڈی | dishes | dish | serves=6 | serving=1 bowl | cooked=1500
chicken_meat_raw 1000, oil_vegetable 140, onion 200, tomato 300, dahi 150, cream 100, ginger 20, garlic 20, green_chilli 20, salt 14, red_chilli_powder 8, turmeric 2, cumin 3, coriander_seed 5
> Fry the onion soft, add ginger-garlic and chicken and brown. Add tomatoes, yogurt and spices and cook until the oil separates. Stir in cream, cover and cook on low heat in the handi for 10 minutes.

@ chicken_tikka | Chicken tikka (leg piece, grilled) | چکن تکہ | bbq | dish | serves=8 | serving=1 piece | cooked=950
chicken_meat_raw 1200, dahi 150, oil_vegetable 30, lemon_juice 30, ginger 20, garlic 20, salt 14, red_chilli_powder 10, cumin 3, coriander_seed 4, curry_powder 5
> Score the chicken pieces and marinate in yogurt, lemon, ginger-garlic and spices for at least four hours. Grill over charcoal or in a hot oven, turning and basting with a little oil, until charred at the edges and cooked through.

@ chicken_boti | Chicken boti (tikka boti) | چکن بوٹی | bbq | dish | serves=5 | serving=1 skewer | cooked=750
chicken_breast_raw 1000, dahi 120, oil_vegetable 30, lemon_juice 25, ginger 15, garlic 15, salt 12, red_chilli_powder 8, cumin 3, coriander_seed 4, curry_powder 5
> Cut boneless chicken into cubes and marinate in yogurt, lemon, ginger-garlic and spices. Thread onto skewers and grill over charcoal until lightly charred.

@ malai_boti | Malai boti | ملائی بوٹی | bbq | dish | serves=5 | serving=1 skewer | cooked=800
chicken_breast_raw 1000, cream 150, dahi 80, cheese_cream 50, oil_vegetable 30, lemon_juice 20, ginger 15, garlic 15, salt 12, black_pepper 5, cardamom 2, green_chilli 10
> Marinate chicken cubes in cream, yogurt, cream cheese, lemon, ginger-garlic, white pepper and cardamom for several hours. Skewer and grill gently, basting with butter or oil, until just cooked and lightly golden.

@ reshmi_kabab | Reshmi kabab | ریشمی کباب | bbq | dish | serves=6 | serving=1 kabab | cooked=850
chicken_mince 900, cream 100, egg_whole 50, cheese_cream 30, onion 80, ginger 10, garlic 10, green_chilli 10, salt 10, black_pepper 4, oil_vegetable 30
> Mix the chicken mince with cream, egg, cream cheese, onion, ginger-garlic, green chilli and white pepper into a smooth paste. Shape onto skewers and grill over low charcoal, basting with butter or oil.

@ bihari_kabab | Bihari kabab | بہاری کباب | bbq | dish | serves=6 | serving=1 skewer | cooked=750
beef_raw 1000, oil_mustard 60, dahi 100, onion 100, ginger 20, garlic 20, salt 14, red_chilli_powder 8, papaya 50, curry_powder 8, nutmeg 1
> Cut the beef into thin strips and marinate with raw papaya paste, yogurt, fried onion, ginger-garlic, spices and mustard oil overnight. Thread onto skewers and grill over charcoal, finishing with a smoke of hot coal.

@ seekh_kabab_beef | Seekh kabab (beef) | بیف سیخ کباب | bbq | dish | serves=8 | serving=1 kabab | cooked=850
beef_mince_raw 1000, onion 100, ginger 15, garlic 15, green_chilli 20, coriander_leaves 15, salt 14, red_chilli_powder 8, cumin 4, coriander_seed 5, curry_powder 5, oil_vegetable 20
> Squeeze the water from grated onion and knead it into the mince with ginger-garlic, chillies, herbs and spices until sticky. Press onto skewers and grill over hot charcoal, turning, until browned and cooked through.

@ seekh_kabab_chicken | Seekh kabab (chicken) | چکن سیخ کباب | bbq | dish | serves=8 | serving=1 kabab | cooked=800
chicken_mince 1000, onion 100, ginger 15, garlic 15, green_chilli 20, coriander_leaves 15, salt 14, red_chilli_powder 8, cumin 4, curry_powder 5, oil_vegetable 30
> Knead the chicken mince with squeezed onion, ginger-garlic, chillies, herbs and spices. Shape onto skewers and grill, basting with a little oil, until cooked through.

@ gola_kabab | Gola kabab | گولا کباب | bbq | dish | serves=6 | serving=1 kabab | cooked=780
beef_mince_raw 1000, papaya 40, onion 80, ginger 15, garlic 15, salt 14, red_chilli_powder 10, curry_powder 6, ghee 30
> Grind the mince very fine with raw papaya, fried onion, ginger-garlic and spices, then rest it. Wrap around thick skewers and grill over charcoal, then smoke with ghee on a hot coal.

@ chicken_sajji | Chicken sajji | چکن سجی | bbq | dish | serves=4 | serving=1/4 chicken | cooked=600
chicken_whole_raw 900, lemon_juice 40, salt 18, black_pepper 5, red_chilli_powder 5, oil_vegetable 20
> Marinate a whole chicken with salt, lemon and pepper for several hours. Roast slowly on a skewer by an open fire (or in a hot oven) until the skin is crisp and the meat is cooked through.

@ lamb_sajji | Lamb sajji | لیمب سجی | bbq | dish | serves=6 | serving=1 portion | cooked=1050
mutton_raw 1500, salt 20, lemon_juice 30, black_pepper 4
> Rub the leg or shoulder with salt only, as in Balochistan, and roast slowly by an open fire for several hours until the fat renders and the meat is tender.

@ chicken_shawarma | Chicken shawarma (Pakistani style) | چکن شوارما | fast_food | dish | serves=6 | serving=1 shawarma | cooked=1300
chicken_breast_raw 600, pita 420, mayonnaise 90, dahi 60, cabbage 120, cucumber 60, onion 60, ketchup 30, oil_vegetable 30, garlic 10, lemon_juice 15, salt 6, black_pepper 2, red_chilli_powder 3
> Marinate thin chicken strips with yogurt, lemon, garlic and spices and cook on a hot pan or griddle. Spread garlic mayo sauce on warm pita, fill with chicken, cabbage, cucumber and onion with a little ketchup, and roll tightly.

@ chicken_broast | Chicken broast (fried, quarter) | چکن بروسٹ | fast_food | dish | serves=4 | serving=1 quarter | cooked=820
chicken_whole_raw 850, maida 100, cornflour 30, egg_whole 50, milk_whole 60, oil_vegetable 100, salt 14, black_pepper 4, red_chilli_powder 5, garlic 10
> Marinate chicken quarters with salt, garlic and spices. Dip in egg and milk, then coat in seasoned flour and cornflour. Pressure-fry or deep-fry until golden and cooked through, and drain well; the oil listed is the amount absorbed, not the frying oil.

@ chicken_paratha_roll | Chicken paratha roll | چکن پراٹھا رول | fast_food | dish | serves=6 | serving=1 roll | cooked=1250
chicken_breast_raw 500, atta_wholewheat 300, maida 100, oil_vegetable 90, dahi 50, mayonnaise 60, onion 80, chili_sauce 40, lemon_juice 15, ginger 8, garlic 8, salt 8, red_chilli_powder 5, water 180
> Grill marinated chicken tikka pieces. Make thin layered parathas with a little oil. Spread chutney and garlic mayo, add the chicken and sliced onion and roll in paper.

@ bun_kabab | Bun kabab (daal and egg) | بن کباب | fast_food | dish | serves=6 | serving=1 bun kabab | cooked=900
bun 360, chana_dal_raw 150, potato_boiled 100, egg_whole 100, oil_vegetable 80, onion 60, ketchup 30, mint_leaves 10, green_chilli 10, salt 6, red_chilli_powder 3, cumin 2
> Boil the chana daal soft, mash with potato and spices and shape into patties. Dip in beaten egg and shallow-fry. Serve in a toasted bun with onion, mint chutney and ketchup.

@ chana_chaat | Chana chaat | چنا چاٹ | snacks | snack | serves=6 | serving=1 bowl | cooked=1150
chana_cooked 600, potato_boiled 200, onion 80, tomato 120, cucumber 80, tamarind 30, lemon_juice 20, green_chilli 10, coriander_leaves 15, salt 6, cumin 3, red_chilli_powder 2, sugar 10
> Toss boiled chickpeas and potato cubes with chopped onion, tomato, cucumber, green chilli and coriander. Dress with tamarind chutney, lemon juice and chaat masala and serve at once.

@ fruit_chaat | Fruit chaat | فروٹ چاٹ | snacks | snack | serves=6 | serving=1 bowl | cooked=1200
apple 250, banana 250, guava 150, orange 200, grapes 150, pomegranate 100, sugar 20, lemon_juice 20, salt 3
> Chop the fruit into bite-sized pieces and toss with lemon juice, a little sugar and chaat masala. Chill and serve the same day.

@ dahi_baray | Dahi baray | دہی بڑے | snacks | snack | serves=6 | serving=1 plate | cooked=1250
mash_raw 200, dahi 600, oil_vegetable 70, milk_whole 100, sugar 20, tamarind 30, salt 6, cumin 3, red_chilli_powder 2, water 300
> Soak and grind the urad daal to a light batter and fry small baras; the oil listed is the amount absorbed. Soak them in warm water, squeeze gently and arrange in whisked sweetened yogurt. Top with tamarind chutney, roasted cumin and chilli powder.

@ gol_gappay | Gol gappay (pani puri) | گول گپے | snacks | snack | serves=4 | serving=8 pieces | cooked=700
suji 100, maida 40, oil_vegetable 60, chana_cooked 120, potato_boiled 120, tamarind 40, mint_leaves 15, lemon_juice 15, salt 6, cumin 3, water 400
> Fry small semolina puris until puffed and crisp; the oil listed is the amount absorbed. Fill each with chickpeas and potato and the spiced tamarind-mint water, and eat at once.

@ samosa_chaat | Samosa chaat | سموسہ چاٹ | snacks | snack | serves=4 | serving=1 plate | cooked=900
maida 150, oil_vegetable 90, potato_boiled 250, chana_cooked 200, dahi 120, tamarind 30, onion 50, salt 6, cumin 3, red_chilli_powder 3, water 60
> Break freshly fried potato samosas into a plate, cover with hot chickpea curry, whisked yogurt, tamarind chutney and onion, and sprinkle chaat masala.

@ halwa_suji_puri | Halwa puri (2 puris, halwa and chanay) | حلوہ پوری | breakfast | dish | serves=4 | serving=1 plate | cooked=1400
maida 240, oil_vegetable 160, suji 120, ghee 80, sugar 120, chana_cooked 300, onion 60, tomato 60, salt 8, red_chilli_powder 3, water 500
> Fry thin puris in hot oil; the oil listed covers what the puris and chanay absorb. Roast semolina in ghee, add sugar syrup and cook until it leaves the pan for the halwa. Serve two puris with a bowl of halwa and spiced chanay.

@ puri | Puri (fried bread) | پوری | breads | bread | serves=10 | serving=1 puri | cooked=400
maida 150, atta_wholewheat 100, oil_vegetable 80, salt 3, water 110
> Knead a stiff dough, roll small thin circles and deep-fry until puffed and golden. The oil listed is what the puris absorb.

@ tandoori_roti | Tandoori roti | تندوری روٹی | breads | bread | serves=6 | serving=1 roti | cooked=600
atta_wholewheat 450, salt 5, water 300
> Knead whole-wheat flour, salt and water into a soft dough and rest it. Stretch into rounds and slap onto the wall of a hot tandoor until blistered and cooked.

@ sheermal | Sheermal | شیرمال | breads | bread | serves=8 | serving=1 sheermal | cooked=700
maida 450, milk_whole 200, ghee 80, sugar 40, egg_whole 50, yeast 5, saffron 0.2, salt 4
> Make a soft dough with flour, warm milk, ghee, sugar, egg and yeast and let it rise. Shape flat rounds, prick them, bake until golden and brush with saffron milk and ghee.

@ taftan | Taftan | تافتان | breads | bread | serves=8 | serving=1 taftan | cooked=750
maida 500, milk_whole 150, dahi 100, ghee 60, sugar 25, egg_whole 50, yeast 5, salt 5
> Knead flour with milk, yogurt, ghee, sugar, egg and yeast into a soft dough and let it rise. Shape into rounds, decorate and bake in a hot oven or tandoor until golden.

@ bakarkhani | Bakarkhani | باقرخانی | breads | bread | serves=10 | serving=1 bakarkhani | cooked=550
maida 400, ghee 150, milk_whole 100, sugar 30, salt 4, sesame 10
> Make a firm dough with flour, milk and sugar, then laminate it with ghee in several folds. Roll into rounds, sprinkle sesame and bake until crisp and flaky.

@ anda_paratha | Anda paratha (egg paratha) | انڈا پراٹھا | breakfast | bread | serves=4 | serving=1 paratha | cooked=640
atta_wholewheat 300, egg_whole 200, oil_vegetable 80, onion 40, green_chilli 8, salt 5, water 180
> Roll a paratha, cook one side, then pour beaten egg with onion and chilli over and fold or flip so the egg sets inside. Cook both sides with oil until crisp.

@ doodh_patti | Doodh patti chai | دودھ پتی | beverages | beverage | serves=2 | serving=1 cup | cooked=360
milk_whole 300, water 100, tea_black 2, sugar 20, cardamom 1
> Boil milk with a little water, add black tea leaves, sugar and crushed cardamom and simmer until deep tan. Strain into cups.

@ kashmiri_chai | Kashmiri chai (noon chai) | کشمیری چائے | beverages | beverage | serves=4 | serving=1 cup | cooked=800
milk_whole 500, water 600, tea_green 6, baking_soda 1, salt 2, sugar 30, cream 30, pistachios 10, almonds 10, cardamom 2
> Boil green tea leaves with water and a pinch of baking soda, then aerate until the colour turns deep red. Add milk and boil to a pink colour, season with salt and sugar, and serve topped with cream and crushed nuts.

@ sheer_khurma | Sheer khurma | شیر خرمہ | sweets | sweet | serves=8 | serving=1 bowl | cooked=1800
milk_whole 1500, vermicelli 80, sugar 150, ghee 40, dates 100, almonds 30, pistachios 20, cashews 20, raisins 30, cardamom 3, milk_condensed 100
> Fry the vermicelli in ghee until golden. Boil the milk, add the vermicelli, dates, nuts, raisins and cardamom and simmer until slightly thick. Sweeten with sugar and condensed milk and serve warm or chilled.

@ falooda | Falooda | فالودہ | sweets | sweet | serves=4 | serving=1 glass | cooked=1100
milk_whole 600, ice_cream_vanilla 200, sago 30, vermicelli 40, sugar 60, chia 10, pistachios 10, water 200
> Boil the vermicelli and sago and chill them. Layer rose syrup, soaked basil seeds, vermicelli and sago in a tall glass, fill with sweetened chilled milk and top with a scoop of ice cream and pistachios.

@ milk_barfi | Milk barfi | دودھ کی برفی | sweets | sweet | serves=16 | serving=1 piece | cooked=520
milk_powder 250, milk_whole 120, sugar 150, ghee 60, pistachios 15, cardamom 2
> Cook milk, ghee and sugar, then stir in milk powder and cook on low heat until it gathers into a soft dough. Spread in a greased tray, top with pistachios, cool and cut into squares.

@ shahi_tukray | Shahi tukray | شاہی ٹکڑے | sweets | sweet | serves=6 | serving=1 piece | cooked=850
bread_white 200, ghee 100, milk_whole 700, sugar 120, milk_condensed 80, almonds 15, pistachios 15, cardamom 2, saffron 0.2
> Fry bread triangles in ghee until golden. Reduce milk with sugar, condensed milk, cardamom and saffron to a thick rabri. Soak the fried bread in sugar syrup, pour over the rabri and garnish with nuts.

@ zarda | Zarda (sweet rice) | زردہ | sweets | sweet | serves=8 | serving=1 plate | cooked=1500
rice_basmati_raw 500, sugar 350, ghee 100, raisins 40, almonds 30, pistachios 20, coconut_dry 20, cardamom 3, cloves 1, water 1000
> Parboil the rice with food colour and drain. Warm ghee with whole spices, add the rice, sugar, nuts and raisins and steam covered on low heat until the sugar melts and is absorbed.

@ gajrela | Gajrela (carrot kheer) | گجریلا | sweets | sweet | serves=8 | serving=1 bowl | cooked=1500
carrot 500, milk_whole 1500, sugar 150, rice_basmati_raw 50, ghee 20, almonds 20, pistachios 15, cardamom 3
> Simmer grated carrots and soaked rice in milk, stirring often, until thick and creamy. Add sugar, cardamom and ghee and cook a little more, then garnish with nuts.

@ mutanjan | Mutanjan (sweet rice with nuts) | متنجن | sweets | sweet | serves=8 | serving=1 plate | cooked=1600
rice_basmati_raw 500, sugar 400, ghee 120, milk_condensed 100, raisins 40, almonds 40, pistachios 30, coconut_dry 30, cardamom 3, cloves 1, water 1000
> Parboil coloured rice, then layer with sugar, ghee, nuts, raisins and condensed milk. Steam covered on low heat until the syrup is absorbed and the grains are glossy.

@ daal_chawal | Daal chawal (plate) | دال چاول | rice | dish | serves=4 | serving=1 plate | cooked=1600
rice_basmati_raw 300, masoor_raw 200, oil_vegetable 70, onion 80, tomato 80, garlic 8, ginger 8, salt 10, red_chilli_powder 3, turmeric 2, cumin 2, water 1600
> Boil the rice. Cook the masoor daal with salt and turmeric until soft, then temper with fried onion, garlic, cumin and chilli. Serve a ladle of daal over a plate of rice.

@ yakhni_pulao_chicken | Chicken yakhni pulao | چکن یخنی پلاؤ | rice | dish | serves=8 | serving=1 plate | cooked=3200
rice_basmati_raw 800, chicken_meat_raw 700, oil_vegetable 150, onion 250, dahi 100, ginger 20, garlic 20, salt 20, cumin 5, black_pepper 4, cinnamon 3, cardamom 3, cloves 2, bay_leaf 1, coriander_seed 5, water 2200
> Simmer the chicken with onion, ginger, garlic and whole spices for a rich yakhni and strain. Fry onion in oil, add the chicken, yogurt and measured yakhni, bring to a boil, add soaked rice and cook until dry, then steam on low heat.

@ beef_biryani | Beef biryani | بیف بریانی | rice | dish | serves=10 | serving=1 plate | cooked=4500
rice_basmati_raw 1000, beef_raw 900, oil_vegetable 250, onion 400, tomato 400, dahi 250, potato_raw 300, ginger 30, garlic 30, green_chilli 20, salt 25, red_chilli_powder 10, turmeric 3, coriander_seed 8, cumin 5, curry_powder 15, mint_leaves 15, coriander_leaves 15, lemon_juice 20, water 2200
> Cook the beef with ginger-garlic, tomatoes, yogurt, potatoes and spices until tender and the masala is thick. Boil soaked rice until nearly done and drain. Layer rice over the masala with mint, coriander, fried onion and lemon and steam on low heat for 20 minutes.

@ sindhi_biryani | Sindhi biryani (mutton) | سندھی بریانی | rice | dish | serves=10 | serving=1 plate | cooked=4600
rice_basmati_raw 1000, mutton_raw 900, oil_vegetable 280, onion 450, tomato 500, dahi 300, potato_raw 350, plum 60, ginger 30, garlic 30, green_chilli 40, salt 25, red_chilli_powder 15, turmeric 3, curry_powder 20, mint_leaves 20, coriander_leaves 15, water 2200
> Make a spicy mutton masala with fried onion, tomatoes, yogurt, green chillies, potatoes and dried plums. Layer with nearly-cooked rice, mint and coriander and steam on low heat until the flavours combine.

@ kabuli_pulao | Kabuli pulao | کابلی پلاؤ | rice | dish | serves=8 | serving=1 plate | cooked=3300
rice_basmati_raw 800, mutton_raw 700, oil_vegetable 150, onion 200, carrot 250, raisins 80, almonds 30, sugar 15, salt 20, cumin 5, cardamom 3, black_pepper 3, cinnamon 2, water 2200
> Cook the mutton with browned onion and whole spices into a stock. Add soaked rice to the measured stock and cook until dry, then steam. Fry carrot strips and raisins with a little sugar and pile them on top with the almonds.

@ palak_gosht | Palak gosht | پالک گوشت | dishes | dish | serves=6 | serving=1 bowl | cooked=1700
mutton_raw 700, spinach 800, oil_vegetable 150, onion 200, tomato 150, ginger 15, garlic 20, green_chilli 15, salt 14, red_chilli_powder 6, turmeric 2, coriander_seed 5, water 500
> Brown the meat with onion and ginger-garlic, add tomato and spices and cook until the oil separates. Add water and cook until tender, then add chopped spinach and cook down until the water dries.

@ bhindi_gosht | Bhindi gosht | بھنڈی گوشت | dishes | dish | serves=6 | serving=1 bowl | cooked=1550
mutton_raw 600, okra 500, oil_vegetable 170, onion 200, tomato 200, ginger 15, garlic 15, green_chilli 15, salt 12, red_chilli_powder 6, turmeric 2, coriander_seed 5, water 500
> Cook the mutton with onion, ginger-garlic, tomato and spices until tender. Fry the okra separately until it is no longer sticky, fold it into the meat and simmer for 10 minutes.

@ daal_gosht | Daal gosht | دال گوشت | dishes | dish | serves=6 | serving=1 bowl | cooked=1800
mutton_raw 500, chana_dal_raw 250, oil_vegetable 150, onion 200, tomato 200, ginger 15, garlic 15, salt 14, red_chilli_powder 6, turmeric 3, coriander_seed 5, curry_powder 5, water 1300
> Brown the meat with onion, ginger-garlic, tomato and spices. Add the soaked chana daal and water and simmer until the meat is tender and the daal is soft but holding its shape. Finish with garam masala and coriander.

@ aloo_qeema | Aloo qeema | آلو قیمہ | dishes | dish | serves=6 | serving=1 bowl | cooked=1500
beef_mince_raw 700, potato_raw 400, oil_vegetable 120, onion 200, tomato 200, ginger 15, garlic 15, green_chilli 15, salt 12, red_chilli_powder 6, turmeric 2, coriander_seed 5, curry_powder 4, water 250
> Fry the onion, add mince and ginger-garlic and cook until the moisture dries. Add tomatoes and spices and cook until the oil separates, then add cubed potatoes and a little water and cook until soft.

@ shalgam_gosht | Shalgam gosht (turnip and meat) | شلجم گوشت | dishes | dish | serves=6 | serving=1 bowl | cooked=1700
mutton_raw 600, turnip 700, oil_vegetable 150, onion 200, tomato 150, ginger 15, garlic 15, salt 12, red_chilli_powder 6, turmeric 2, coriander_seed 5, water 500
> Brown the mutton with onion, ginger-garlic, tomatoes and spices until the oil separates. Add water and cook until nearly tender, then add turnip chunks and cook until soft and the gravy is thick.

@ aloo_anday | Aloo anday (potato and egg curry) | آلو انڈے | dishes | dish | serves=5 | serving=1 bowl | cooked=1300
egg_boiled 500, potato_raw 400, oil_vegetable 100, onion 150, tomato 200, ginger 10, garlic 10, salt 10, red_chilli_powder 5, turmeric 2, coriander_seed 4, water 400
> Make a masala with fried onion, ginger-garlic, tomatoes and spices. Add potatoes and water and cook until soft, then add the peeled boiled eggs and simmer for a few minutes.

@ aloo_gobi | Aloo gobi | آلو گوبھی | vegetables | dish | serves=5 | serving=1 bowl | cooked=1100
potato_raw 400, cauliflower 500, oil_vegetable 90, onion 100, tomato 100, ginger 10, garlic 10, salt 8, red_chilli_powder 4, turmeric 2, cumin 3
> Temper cumin in oil, add onion, ginger-garlic and tomato and spices, then potatoes and cauliflower florets. Cover and cook on low heat until tender, stirring gently.

@ bhindi_masala | Bhindi masala | بھنڈی مصالحہ | vegetables | dish | serves=4 | serving=1 bowl | cooked=650
okra 600, oil_vegetable 80, onion 120, tomato 100, salt 7, red_chilli_powder 3, turmeric 1, coriander_seed 3, cumin 2
> Fry sliced okra in oil until it stops being sticky and set aside. Cook onion, tomato and spices into a masala, add the okra back and stir-fry until tender.

@ aloo_baingan | Aloo baingan | آلو بینگن | vegetables | dish | serves=5 | serving=1 bowl | cooked=1000
eggplant 500, potato_raw 300, oil_vegetable 100, onion 100, tomato 150, garlic 10, salt 8, red_chilli_powder 4, turmeric 2, cumin 2
> Fry onion and garlic, add tomatoes and spices, then cubed potatoes and eggplant. Cover and cook on low heat until both are soft.

@ tinda_masala | Tinda masala | ٹینڈے | vegetables | dish | serves=4 | serving=1 bowl | cooked=750
tinda_pumpkin_cooked 600, oil_vegetable 70, onion 100, tomato 120, salt 6, red_chilli_powder 3, turmeric 1, coriander_seed 3
> Cook onion and tomato with spices into a masala, add the peeled tinda and a splash of water and cook covered until soft.

@ kaddu_sabzi | Kaddu ki sabzi (bottle gourd) | کدو کی سبزی | vegetables | dish | serves=4 | serving=1 bowl | cooked=800
bottle_gourd 800, oil_vegetable 70, onion 100, tomato 120, garlic 8, salt 7, red_chilli_powder 3, turmeric 1
> Fry onion and garlic, add tomato and spices and cook to a masala. Add cubed bottle gourd, cover and cook on low heat in its own water until soft.

@ karela_sabzi | Karela (bitter gourd, dry) | کریلے | vegetables | dish | serves=4 | serving=1 bowl | cooked=550
bitter_gourd 600, oil_vegetable 90, onion 150, tomato 80, salt 8, red_chilli_powder 3, turmeric 1, coriander_seed 3
> Scrape and slice the bitter gourd, rub with salt and squeeze out the bitter juice. Fry with onions until browned, add tomato and spices and cook until dry.

@ anda_bhurji | Anda bhurji (spiced scrambled egg) | انڈا بھرجی | breakfast | dish | serves=2 | serving=1 plate | cooked=280
egg_whole 200, oil_vegetable 25, onion 50, tomato 50, green_chilli 5, salt 3, red_chilli_powder 1, turmeric 0.5
> Soften onion, tomato and green chilli in oil, add the beaten eggs with salt and spices and stir over medium heat until just set.

@ masala_omelette | Masala omelette | مصالحہ آملیٹ | breakfast | dish | serves=1 | serving=1 omelette | cooked=135
egg_whole 100, oil_vegetable 10, onion 20, tomato 20, green_chilli 3, coriander_leaves 2, salt 1
> Beat the eggs with chopped onion, tomato, green chilli, coriander and salt, and cook in a hot oiled pan until set on both sides.

@ fried_fish_lahori | Lahori fried fish | لاہوری فرائی مچھلی | dishes | dish | serves=5 | serving=1 portion | cooked=850
fish_carp 900, besan 80, oil_vegetable 90, lemon_juice 30, ginger 10, garlic 15, salt 12, red_chilli_powder 8, cumin 3, egg_whole 50
> Marinate the fish with lemon, ginger-garlic and spices, coat in a spiced gram-flour batter with ajwain and deep-fry until crisp. The oil listed is the amount absorbed.

@ fish_pakora | Fish pakora | فش پکوڑا | snacks | snack | serves=5 | serving=6 pieces | cooked=750
fish_tilapia 700, besan 100, oil_vegetable 90, egg_whole 50, lemon_juice 20, ginger 10, garlic 10, salt 10, red_chilli_powder 6
> Cut boneless fish into strips, marinate with lemon, ginger-garlic and spices, dip in gram-flour batter and deep-fry until golden.

@ chicken_corn_soup | Chicken corn soup (Pakistani style) | چکن کارن سوپ | soups | dish | serves=6 | serving=1 bowl | cooked=1800
chicken_breast_raw 250, corn_sweet 200, cornflour 40, egg_whole 100, soy_sauce 20, vinegar 15, salt 10, black_pepper 3, water 1500
> Simmer chicken in water to make stock, shred the meat and return it with sweetcorn. Thicken with cornflour mixed in water and swirl in beaten egg, then season with salt, pepper, soy sauce and vinegar.

@ chicken_karahi_restaurant | Chicken karahi (restaurant, butter finish) | ریسٹورنٹ چکن کڑاہی | dishes | dish | serves=4 | serving=1 bowl | cooked=1300
chicken_meat_raw 1000, oil_vegetable 150, butter 50, tomato 500, ginger 30, garlic 30, green_chilli 30, salt 14, red_chilli_powder 8, black_pepper 3, cumin 4, coriander_seed 5, cream 50
> Cook as a home karahi with tomatoes on high heat until the oil separates, then finish with butter and a swirl of cream as many restaurants do.
# ===== more everyday dishes =====
@ karela_gosht | Karela gosht | کریلا گوشت | dishes | dish | serves=6 | serving=1 bowl | cooked=1450
mutton_raw 600, bitter_gourd 500, oil_vegetable 160, onion 250, tomato 200, ginger 15, garlic 15, salt 14, red_chilli_powder 6, turmeric 2, coriander_seed 5, water 500
> Scrape, slice and salt the bitter gourd, squeeze it and fry until browned. Cook the mutton with onion, ginger-garlic, tomatoes and spices until tender, add the fried karela and simmer for 10 minutes.

@ gobi_gosht | Gobhi gosht (cauliflower and meat) | گوبھی گوشت | dishes | dish | serves=6 | serving=1 bowl | cooked=1650
mutton_raw 600, cauliflower 600, oil_vegetable 150, onion 200, tomato 200, ginger 15, garlic 15, salt 14, red_chilli_powder 6, turmeric 2, coriander_seed 5, water 500
> Brown the meat with onion, ginger-garlic, tomatoes and spices and cook until tender. Add cauliflower florets and cook covered on low heat until soft but holding shape.

@ arvi_gosht | Arvi gosht (taro and meat) | اروی گوشت | dishes | dish | serves=6 | serving=1 bowl | cooked=1650
mutton_raw 600, arvi 600, oil_vegetable 150, onion 200, tomato 200, ginger 15, garlic 15, salt 14, red_chilli_powder 6, turmeric 2, coriander_seed 5, water 500
> Boil and peel the arvi. Cook the meat with onion, ginger-garlic, tomatoes and spices until tender, then add the arvi and simmer until the gravy coats it.

@ lauki_gosht | Lauki gosht (bottle gourd and meat) | لوکی گوشت | dishes | dish | serves=6 | serving=1 bowl | cooked=1700
mutton_raw 600, bottle_gourd 700, oil_vegetable 140, onion 200, tomato 200, ginger 15, garlic 15, salt 14, red_chilli_powder 6, turmeric 2, coriander_seed 5, water 400
> Cook the meat with onion, ginger-garlic, tomatoes and spices until tender. Add bottle gourd chunks and cook covered until soft and the gravy thickens.

@ tinda_gosht | Tinda gosht | ٹینڈے گوشت | dishes | dish | serves=6 | serving=1 bowl | cooked=1550
mutton_raw 600, tinda_pumpkin_cooked 600, oil_vegetable 140, onion 200, tomato 200, ginger 15, garlic 15, salt 14, red_chilli_powder 6, turmeric 2, coriander_seed 5, water 400
> Cook the meat with onion, ginger-garlic, tomatoes and spices until tender, add peeled tinda and simmer until soft.

@ dahi_gosht | Dahi gosht (yogurt mutton curry) | دہی گوشت | dishes | dish | serves=6 | serving=1 bowl | cooked=1500
mutton_raw 900, dahi 400, oil_vegetable 150, onion 250, ginger 20, garlic 20, salt 14, red_chilli_powder 6, coriander_seed 6, cumin 3, curry_powder 5, water 400
> Brown the meat with onion and ginger-garlic, stir in whisked yogurt and spices and cook on medium heat until the oil separates. Add a little water and simmer until tender.

@ bhuna_gosht | Bhuna gosht (dry mutton) | بھنا گوشت | dishes | dish | serves=6 | serving=1 bowl | cooked=1150
mutton_raw 1000, oil_vegetable 150, onion 300, tomato 200, dahi 100, ginger 25, garlic 25, salt 15, red_chilli_powder 8, coriander_seed 6, cumin 4, curry_powder 6, water 300
> Fry onions deep golden, add the meat and ginger-garlic and keep frying, adding splashes of water, until the meat is tender and coated in a dark, dry masala.

@ achari_gosht | Achari gosht | اچاری گوشت | dishes | dish | serves=6 | serving=1 bowl | cooked=1450
mutton_raw 900, oil_mustard 150, onion 200, tomato 250, dahi 150, ginger 20, garlic 20, green_chilli 20, salt 14, red_chilli_powder 8, fennel 4, nigella_like_poppy 3, fenugreek_seed 2, mustard_seed 3, water 400
> Crackle the pickling seeds in mustard oil, add onion, ginger-garlic and meat and brown. Add tomatoes, yogurt and spices, then water, and cook until tender with the oil on top.

@ rogan_josh | Mutton rogan josh | روغن جوش | dishes | dish | serves=6 | serving=1 bowl | cooked=1450
mutton_raw 1000, oil_vegetable 150, dahi 250, onion 150, ginger_powder 6, fennel 6, red_chilli_powder 10, cardamom 3, cloves 2, cinnamon 2, bay_leaf 1, salt 14, water 500
> Fry the mutton with whole spices, add onion, then whisked yogurt with Kashmiri chilli, fennel and dry ginger. Add water and simmer slowly until the meat is tender and the red oil rises.

@ namkeen_karahi | Namkeen karahi (Peshawari, salt and pepper) | نمکین کڑاہی | dishes | dish | serves=6 | serving=1 bowl | cooked=1300
mutton_raw 1000, ghee 150, tomato 250, green_chilli 30, salt 16, black_pepper 6, water 400
> Cook the mutton in its own fat and ghee with salt until tender. Add whole tomatoes, peel them off as they soften, and cook on high heat with black pepper and green chillies until glossy.

@ dampukht | Dampukht (Balochi slow-cooked mutton) | دم پخت | dishes | dish | serves=6 | serving=1 portion | cooked=1150
mutton_raw 1400, salt 18, onion 100, black_pepper 4
> Seal the mutton with salt and onion in a heavy pot and cook on very low heat in its own juices for 3-4 hours without water, until tender.

@ katakat | Katakat (mixed offal) | کٹاکٹ | dishes | dish | serves=5 | serving=1 plate | cooked=1000
lamb_liver 300, lamb_kidney 250, beef_brain 200, mutton_raw 200, butter 60, oil_vegetable 60, tomato 250, onion 100, ginger 15, garlic 15, green_chilli 20, salt 12, red_chilli_powder 6, black_pepper 4
> Chop liver, kidneys, brain and meat on a hot griddle with butter, oil, tomatoes and spices, beating with two flat spatulas until finely minced and cooked.

@ maghaz_masala | Maghaz masala (brain curry) | مغز مصالحہ | dishes | dish | serves=4 | serving=1 bowl | cooked=650
beef_brain 400, oil_vegetable 80, onion 100, tomato 150, ginger 10, garlic 10, green_chilli 10, salt 8, red_chilli_powder 4, turmeric 2
> Clean and boil the brain briefly. Cook onion, tomato, ginger-garlic and spices into a masala and fold in the brain in chunks, cooking gently.

@ bhindi_qeema | Bhindi qeema | بھنڈی قیمہ | dishes | dish | serves=5 | serving=1 bowl | cooked=1100
beef_mince_raw 500, okra 400, oil_vegetable 130, onion 150, tomato 150, ginger 10, garlic 10, salt 10, red_chilli_powder 5, turmeric 2, coriander_seed 4
> Cook the mince with onion, ginger-garlic, tomatoes and spices until dry. Fry the okra separately until no longer sticky, combine and cook a few minutes more.

@ chicken_qeema_matar | Chicken qeema matar | چکن قیمہ مٹر | dishes | dish | serves=5 | serving=1 bowl | cooked=1100
chicken_mince 600, peas_green 300, oil_vegetable 100, onion 150, tomato 200, ginger 10, garlic 10, salt 10, red_chilli_powder 5, turmeric 2, coriander_seed 4
> Cook the chicken mince with onion and ginger-garlic, add tomatoes and spices and cook until the oil separates. Add peas with a splash of water and cook until tender.

@ mutton_qeema | Mutton qeema | مٹن قیمہ | dishes | dish | serves=5 | serving=1 bowl | cooked=950
mutton_mince 700, oil_vegetable 100, onion 200, tomato 200, ginger 15, garlic 15, green_chilli 15, salt 10, red_chilli_powder 5, turmeric 2, coriander_seed 4, curry_powder 4
> Fry the onion, add the mince and ginger-garlic and cook until dry. Add tomatoes and spices and cook until the oil separates, then finish with green chilli and coriander.

@ chicken_saag | Chicken saag | چکن ساگ | dishes | dish | serves=6 | serving=1 bowl | cooked=1500
chicken_meat_raw 800, mustard_greens 600, spinach 200, oil_vegetable 120, butter 30, onion 150, tomato 150, ginger 15, garlic 20, green_chilli 15, salt 12, red_chilli_powder 5, corn_flour 20
> Boil and blend the mustard greens and spinach with a little maize flour. Cook the chicken with onion, ginger-garlic, tomatoes and spices, then stir in the saag and simmer, finishing with butter.

@ murgh_cholay | Murgh cholay (chicken with chickpeas) | مرغ چھولے | dishes | dish | serves=6 | serving=1 bowl | cooked=1700
chicken_meat_raw 600, chana_raw 300, oil_vegetable 140, onion 200, tomato 250, ginger 15, garlic 15, salt 14, red_chilli_powder 6, turmeric 2, coriander_seed 5, curry_powder 5, water 1200
> Boil the soaked chickpeas until tender. Cook the chicken with onion, ginger-garlic, tomatoes and spices, add the chickpeas with some of their water and simmer until thick.

@ chicken_tikka_masala | Chicken tikka masala | چکن تکہ مصالحہ | dishes | dish | serves=5 | serving=1 bowl | cooked=1250
chicken_breast_raw 800, dahi 100, butter 40, oil_vegetable 60, onion 150, tomato 400, cream 120, ginger 15, garlic 15, salt 12, red_chilli_powder 6, curry_powder 8, fenugreek_seed 1, sugar 8
> Grill yogurt-marinated chicken pieces. Make a smooth sauce of onion, tomatoes, ginger-garlic, butter and spices, add cream and dried fenugreek, then fold in the grilled chicken and simmer briefly.

@ chicken_changezi | Chicken changezi | چکن چنگیزی | dishes | dish | serves=6 | serving=1 bowl | cooked=1450
chicken_meat_raw 1000, oil_vegetable 100, butter 40, tomato 400, dahi 150, cream 120, ginger 20, garlic 20, green_chilli 20, salt 14, red_chilli_powder 8, cumin 3, curry_powder 6
> Fry the chicken in oil and butter, add tomato puree, yogurt and spices and cook until the oil separates. Finish with cream, green chillies and a little butter.

@ chargha | Chargha (steamed and fried whole chicken) | چرغہ | fast_food | dish | serves=4 | serving=1/4 chicken | cooked=700
chicken_whole_raw 900, dahi 100, lemon_juice 30, oil_vegetable 80, ginger 10, garlic 15, salt 14, red_chilli_powder 8, curry_powder 6
> Marinate a whole chicken in yogurt, lemon and spices, steam it until cooked, then deep-fry briefly until the skin is crisp. The oil listed is what the chicken absorbs.

@ mutton_raan | Mutton raan (roast leg) | مٹن ران | bbq | dish | serves=8 | serving=1 portion | cooked=1300
lamb_leg 1800, dahi 200, oil_vegetable 60, lemon_juice 40, ginger 25, garlic 30, salt 22, red_chilli_powder 10, curry_powder 10, papaya 50
> Score the leg deeply and marinate overnight in yogurt, raw papaya, ginger-garlic, lemon and spices. Roast covered on low heat for several hours, then uncover and brown.

@ mutton_tikka | Mutton tikka boti | مٹن تکہ بوٹی | bbq | dish | serves=5 | serving=1 skewer | cooked=700
mutton_lean_raw 1000, dahi 120, papaya 40, oil_vegetable 30, lemon_juice 25, ginger 15, garlic 15, salt 12, red_chilli_powder 8, curry_powder 5
> Marinate mutton cubes with raw papaya, yogurt, lemon and spices overnight, thread onto skewers and grill over charcoal until tender.

@ shish_tawook | Shish tawook | شیش طاووق | bbq | dish | serves=5 | serving=1 skewer | cooked=780
chicken_breast_raw 1000, dahi 100, oil_olive 40, lemon_juice 40, garlic 20, tomato_paste 20, salt 10, black_pepper 3, red_chilli_powder 4
> Marinate chicken cubes with yogurt, olive oil, lemon, garlic and tomato paste. Skewer and grill until lightly charred.

@ hara_masala_chicken | Green masala chicken | ہرا مصالحہ چکن | dishes | dish | serves=6 | serving=1 bowl | cooked=1350
chicken_meat_raw 1000, oil_vegetable 130, dahi 150, coriander_leaves 60, mint_leaves 30, green_chilli 40, ginger 20, garlic 20, lemon_juice 20, salt 14, cumin 4
> Blend coriander, mint, green chillies, ginger, garlic and lemon to a green paste. Cook the chicken in oil with the paste and yogurt until done and the oil separates.

@ mutton_handi | Mutton handi | مٹن ہانڈی | dishes | dish | serves=6 | serving=1 bowl | cooked=1450
mutton_raw 1000, oil_vegetable 150, onion 200, tomato 250, dahi 150, cream 80, ginger 20, garlic 20, green_chilli 20, salt 14, red_chilli_powder 8, coriander_seed 5, water 400
> Brown the mutton with onion and ginger-garlic, add tomatoes, yogurt and spices and cook until tender. Finish with cream and cook covered on low heat in the clay pot.

@ tawa_machli | Tawa machli (pan-fried fish) | توا مچھلی | dishes | dish | serves=4 | serving=1 portion | cooked=650
fish_tilapia 800, oil_vegetable 70, lemon_juice 30, ginger 10, garlic 15, salt 10, red_chilli_powder 6, turmeric 2, cumin 3
> Marinate fish slices with lemon, ginger-garlic and spices and shallow-fry on a hot griddle until crisp on both sides.

@ prawn_karahi | Prawn karahi | جھینگا کڑاہی | dishes | dish | serves=4 | serving=1 bowl | cooked=850
prawns_raw 700, oil_vegetable 100, tomato 300, onion 80, ginger 15, garlic 15, green_chilli 15, salt 10, red_chilli_powder 5, turmeric 1, coriander_seed 3
> Cook tomatoes, onion, ginger-garlic and spices into a thick karahi masala, add the prawns and cook on high heat for a few minutes until just done.

@ beef_yakhni_pulao | Beef yakhni pulao | بیف یخنی پلاؤ | rice | dish | serves=8 | serving=1 plate | cooked=3300
rice_basmati_raw 800, beef_raw 700, oil_vegetable 150, onion 250, dahi 80, ginger 20, garlic 20, salt 20, cumin 5, black_pepper 4, cinnamon 3, cardamom 3, cloves 2, bay_leaf 1, coriander_seed 5, water 2400
> Simmer the beef with onion, ginger, garlic and whole spices for a rich yakhni and strain. Fry onion, add the meat, yogurt and measured yakhni, then the soaked rice, and cook until dry before steaming.

@ aloo_tahari | Aloo tahari (potato rice) | آلو تہاری | rice | dish | serves=6 | serving=1 plate | cooked=2200
rice_basmati_raw 500, potato_raw 400, oil_vegetable 120, onion 150, tomato 150, ginger 10, garlic 10, salt 15, red_chilli_powder 5, turmeric 3, cumin 3, water 1100
> Fry onion, add ginger-garlic, tomatoes, spices and potato cubes. Pour in water, add the soaked rice and cook until the water is absorbed, then steam on low heat.

@ cholay_pulao | Cholay pulao (chickpea rice) | چھولے پلاؤ | rice | dish | serves=6 | serving=1 plate | cooked=2300
rice_basmati_raw 500, chana_raw 200, oil_vegetable 120, onion 200, salt 15, cumin 4, black_pepper 3, cinnamon 2, cardamom 2, cloves 1, bay_leaf 1, water 1800
> Boil the soaked chickpeas. Fry onion with whole spices, add the chickpeas and measured water, then the soaked rice, and cook until dry before steaming.

@ rajma_chawal | Rajma chawal (plate) | راجما چاول | rice | dish | serves=4 | serving=1 plate | cooked=1700
rice_basmati_raw 300, rajma_raw 200, oil_vegetable 70, onion 120, tomato 150, ginger 8, garlic 8, salt 10, red_chilli_powder 4, turmeric 1, coriander_seed 3, water 1500
> Soak and boil the kidney beans until soft. Cook onion, tomatoes and spices into a masala, add the beans and simmer to a thick curry, and serve over boiled rice.

@ mandi_chicken | Chicken mandi (with rice) | چکن مندی | rice | dish | serves=6 | serving=1 plate | cooked=2800
rice_basmati_raw 600, chicken_whole_raw 1000, oil_vegetable 80, butter 30, onion 150, salt 18, black_pepper 4, cumin 4, cardamom 3, cinnamon 2, cloves 1, bay_leaf 1, water 1300
> Rub the chicken with mandi spices and roast it. Cook the rice in chicken stock with whole spices and onion, then rest the roasted chicken over the rice and smoke briefly.

@ chapshuro | Chapshuro (Hunza meat pie) | چپ شورو | breads | bread | serves=6 | serving=1 chapshuro | cooked=950
atta_wholewheat 450, beef_mince_raw 350, onion 120, green_chilli 15, coriander_leaves 10, salt 8, black_pepper 2, oil_vegetable 40, water 250
> Fill thin whole-wheat dough rounds with spiced mince, onion and green chilli, seal and cook on a griddle or bake until browned.

@ kulcha | Kulcha (plain) | کلچہ | breads | bread | serves=8 | serving=1 kulcha | cooked=760
maida 500, dahi 100, milk_whole 100, oil_vegetable 30, baking_powder 5, baking_soda 2, sugar 10, salt 6, water 120
> Knead a soft dough with flour, yogurt, milk, oil and leavening and rest it. Roll into rounds and cook in a tandoor or a hot pan until puffed and spotted.

@ roomali_roti | Roomali roti | رومالی روٹی | breads | bread | serves=8 | serving=1 roti | cooked=450
maida 200, atta_wholewheat 150, milk_whole 60, oil_vegetable 15, salt 4, water 150
> Knead a very soft dough, stretch paper-thin over the knuckles and cook in seconds on an upturned wok.

@ garlic_naan | Garlic naan | گارلک نان | breads | bread | serves=6 | serving=1 naan | cooked=650
maida 450, dahi 80, milk_whole 80, oil_vegetable 20, butter 40, garlic 20, yeast 5, sugar 8, salt 6, water 120
> Make a soft leavened dough, shape naans, press chopped garlic on top and bake in a hot tandoor or oven, then brush with butter.

@ cheese_naan | Cheese naan | چیز نان | breads | bread | serves=6 | serving=1 naan | cooked=800
maida 450, cheese_mozzarella 150, dahi 80, milk_whole 80, oil_vegetable 20, butter 30, yeast 5, sugar 8, salt 6, water 120
> Stuff leavened naan dough with grated cheese, seal and roll out, bake in a hot tandoor or oven and brush with butter.

@ keema_naan | Keema naan | قیمہ نان | breads | bread | serves=6 | serving=1 naan | cooked=900
maida 450, beef_mince_raw 250, onion 60, dahi 80, milk_whole 80, oil_vegetable 30, butter 20, yeast 5, salt 8, red_chilli_powder 3, curry_powder 3, water 120
> Cook the mince dry with onion and spices, stuff it into leavened dough, roll out and bake in a hot tandoor or oven.

@ missi_roti | Missi roti (gram-flour roti) | مسی روٹی | breads | bread | serves=6 | serving=1 roti | cooked=520
besan 200, atta_wholewheat 150, onion 60, green_chilli 10, coriander_leaves 10, ghee 30, salt 5, red_chilli_powder 2, cumin 2, water 180
> Knead gram flour and wheat flour with onion, chilli, herbs and spices, roll out and cook on a griddle, brushing with ghee.

@ aloo_tikki | Aloo tikki | آلو ٹکی | snacks | snack | serves=8 | serving=1 tikki | cooked=600
potato_boiled 600, bread_white 60, oil_vegetable 70, coriander_leaves 10, green_chilli 10, salt 7, red_chilli_powder 3, cumin 2
> Mash boiled potatoes with breadcrumbs, herbs and spices, shape into patties and shallow-fry until crisp. The oil listed is the amount absorbed.

@ corn_pakora | Corn pakora | کارن پکوڑا | snacks | snack | serves=5 | serving=5 pieces | cooked=520
corn_sweet 300, besan 120, oil_vegetable 90, onion 60, green_chilli 10, salt 6, red_chilli_powder 3, water 80
> Mix sweetcorn and onion with a thick spiced gram-flour batter and deep-fry spoonfuls until golden. The oil listed is the amount absorbed.

@ naan_khatai | Naan khatai | نان خطائی | sweets | sweet | serves=20 | serving=1 biscuit | cooked=545
maida 200, besan 60, suji 30, ghee 150, sugar 120, baking_powder 3, cardamom 2
> Cream ghee and sugar, mix in the flours, semolina, cardamom and baking powder, shape small rounds and bake until just golden at the base.

@ motichoor_laddu | Motichoor laddu | موتی چور لڈو | sweets | sweet | serves=16 | serving=1 laddu | cooked=720
besan 250, ghee 120, sugar 350, cardamom 2, pistachios 10, water 200
> Fry tiny gram-flour droplets (boondi) in ghee, soak them in sugar syrup with cardamom and shape into round laddus.

@ panjeeri | Panjeeri | پنجیری | sweets | sweet | serves=15 | serving=2 tbsp | cooked=900
atta_wholewheat 300, ghee 200, sugar 200, almonds 60, cashews 40, coconut_dry 40, sesame 20, poppy_seed 15, raisins 30, cardamom 3
> Roast whole-wheat flour slowly in ghee until fragrant and brown, then mix in sugar, roasted nuts, coconut, seeds and raisins.

@ atta_halwa | Atta halwa | آٹے کا حلوہ | sweets | sweet | serves=6 | serving=1 bowl | cooked=700
atta_wholewheat 150, ghee 120, sugar 150, almonds 15, cardamom 2, water 450
> Roast the flour in ghee until deep brown, add hot sugar syrup with cardamom and stir until it thickens and leaves the pan.

@ pinni | Pinni | پنی | sweets | sweet | serves=15 | serving=1 pinni | cooked=750
atta_wholewheat 250, ghee 180, sugar 180, milk_powder 80, almonds 50, walnuts 30, raisins 20, cardamom 2
> Roast the flour in ghee, mix in powdered sugar, milk powder and chopped nuts, and shape into firm balls while warm.

@ coconut_barfi | Coconut barfi | ناریل کی برفی | sweets | sweet | serves=16 | serving=1 piece | cooked=540
coconut_dry 200, milk_powder 100, sugar 180, milk_whole 150, ghee 30, cardamom 2
> Cook desiccated coconut with milk, sugar and milk powder until it gathers, add ghee and cardamom, set in a tray and cut.

@ soan_papdi | Soan papdi | سوہن پاپڑی | sweets | sweet | serves=20 | serving=1 piece | cooked=700
besan 120, maida 120, ghee 150, sugar 300, pistachios 15, cardamom 2, water 100
> Roast the flours in ghee. Pull hot sugar syrup into threads and fold with the flour mixture until flaky, then press, set and cut into squares.

@ eid_sawaiyan_dry | Dry sawaiyan (Eid) | سوکھی سویاں | sweets | sweet | serves=6 | serving=1 bowl | cooked=600
vermicelli 250, ghee 80, sugar 150, almonds 20, pistachios 15, coconut_dry 15, cardamom 2, water 250
> Fry the vermicelli in ghee until golden, add water, sugar and cardamom and cook until dry and separate. Garnish with nuts and coconut.

@ shikanjvi | Shikanjvi (desi lemonade) | شکنجبین | beverages | beverage | serves=1 | serving=1 glass | cooked=270
lemon_juice 30, sugar 25, salt 1, water 220
> Stir lemon juice, sugar and a pinch of salt and black salt into chilled water until dissolved.

@ mint_lemonade | Mint lemonade | پودینہ لیمونیڈ | beverages | beverage | serves=1 | serving=1 glass | cooked=300
lemon_juice 30, sugar 30, mint_leaves 5, water 240
> Blend lemon juice, sugar and mint leaves with ice and water until frothy.

@ rose_sharbat | Rose sharbat (rose syrup in water) | گلاب کا شربت | beverages | beverage | serves=1 | serving=1 glass | cooked=270
sugar 30, water 240
> Stir two tablespoons of rose syrup into chilled water. Rose syrups are mostly sugar, so the values shown are for the sugar in a typical serving; with milk, add the milk too.

@ shorba_chicken | Chicken shorba (clear broth) | چکن شوربہ | soups | dish | serves=4 | serving=1 bowl | cooked=1100
chicken_whole_raw 500, onion 80, ginger 10, garlic 10, salt 8, black_pepper 2, cinnamon 1, water 1400
> Simmer chicken pieces with onion, ginger, garlic and whole spices for an hour, skim and strain, and season with salt and pepper.

@ zeera_aloo | Zeera aloo | زیرہ آلو | vegetables | dish | serves=4 | serving=1 bowl | cooked=650
potato_boiled 600, oil_vegetable 60, cumin 6, green_chilli 8, salt 6, red_chilli_powder 2, turmeric 1
> Crackle cumin seeds in hot oil, add boiled potato cubes, salt and spices and toss until lightly crisp.

# ===== everyday staples and sides (so a plan can pair a curry with roti, rice or salad) =====
@ chapati | Chapati (phulka) | چپاتی | breads | bread | serves=10 | serving=1 chapati | cooked=420
atta_wholewheat 300, water 190
> Knead whole-wheat flour and water into a soft dough and rest it for 15 minutes. Roll 30 g balls into thin rounds, cook on a hot tawa on both sides and puff over the flame. Served plain, without ghee.

@ plain_rice | Plain boiled rice | سادہ چاول | rice | dish | serves=5 | serving=1 plate | cooked=1160
rice_basmati_raw 400, salt 4, water 1600
> Rinse and soak the rice for 20 minutes. Boil in plenty of salted water until just tender, drain well and rest covered for 5 minutes.

@ kachumber | Kachumber salad | کچومر سلاد | vegetables | dish | serves=4 | serving=1 small bowl | cooked=530
cucumber 200, tomato 200, onion 100, lemon_juice 20, salt 3, coriander_leaves 10, green_chilli 5
> Dice the cucumber, tomato and onion small, toss with chopped coriander, green chilli, lemon juice and salt just before eating.

@ zeera_raita | Zeera raita | زیرہ رائتہ | vegetables | dish | serves=4 | serving=1 small bowl | cooked=505
dahi 400, cucumber 100, cumin 2, salt 3, mint_leaves 5
> Whisk the yogurt smooth, stir in grated cucumber, salt, chopped mint and dry-roasted crushed cumin.

@ doodh_daliya | Doodh daliya (wheat porridge with milk) | دودھ دلیہ | breakfast | dish | serves=2 | serving=1 bowl | cooked=420
daliya 60, milk_whole 400, sugar 10, water 100
> Dry-roast the cracked wheat for two minutes, add water and cook until it softens, then add milk and simmer, stirring, until creamy. Sweeten lightly.

# ===== added 2026-12-24: common dishes with no trustworthy row (gap review) =====
# Fried items list only the oil the food absorbs (about 10-15% of its fried
# weight), not the oil in the pan. Syrup sweets list only the syrup taken up.

@ aloo_samosa | Aloo samosa | آلو سموسہ | snacks | snack | serves=12 | serving=1 samosa | cooked=1080
maida 250, oil_vegetable 40, salt 10, water 100, potato_boiled 500, peas_green 60, onion 60
green_chilli 10, coriander_leaves 10, cumin 3, coriander_seed 3, red_chilli_powder 3, oil_vegetable 135
> Rub oil into the flour with salt and knead a stiff dough with water. Mash boiled potatoes with peas, onion, green chilli, coriander and roasted spices. Fill triangular cones of rolled dough, seal and deep-fry slowly until crisp. The second oil amount is what the samosas absorb.

@ keema_samosa | Keema samosa | قیمہ سموسہ | snacks | snack | serves=12 | serving=1 samosa | cooked=990
maida 250, oil_vegetable 40, salt 10, water 100, beef_mince_raw 400, onion 150, ginger 10, garlic 10
green_chilli 15, red_chilli_powder 4, cumin 3, coriander_leaves 15, oil_vegetable 140
> Make a stiff dough of flour, oil, salt and water. Cook the mince dry with onion, ginger, garlic and spices and cool it. Fill cones of dough, seal and deep-fry until golden. The second oil amount is what the samosas absorb.

@ aloo_pakora | Aloo pyaz pakora (mixed pakora) | آلو پیاز کے پکوڑے | snacks | snack | serves=8 | serving=5 pieces | cooked=800
besan 200, potato_raw 200, onion 200, spinach 50, green_chilli 15, coriander_leaves 15, salt 8
red_chilli_powder 4, coriander_seed 3, baking_soda 1, water 180, oil_vegetable 130
> Toss sliced potato, onion and spinach with spices, coat with a thick gram-flour batter and deep-fry small spoonfuls until crisp. The oil listed is the amount absorbed.

@ gulab_jamun | Gulab jamun | گلاب جامن | sweets | sweet | serves=20 | serving=1 piece | cooked=800
milk_powder 200, maida 50, ghee 30, baking_soda 1, milk_whole 100, ghee 60, sugar 250, water 150, cardamom 3
> Knead milk powder, flour, a little ghee and milk into a soft dough and roll smooth balls. Fry slowly in ghee until deep brown and soak in warm cardamom syrup. Only the syrup the balls take up is counted; the second ghee amount is what they absorb.

@ nargisi_kofta | Nargisi kofta | نرگسی کوفتہ | dishes | dish | serves=6 | serving=1 kofta with gravy | cooked=1500
beef_mince_raw 500, egg_boiled 300, chana_dal_raw 40, onion 300, ginger 20, garlic 20, salt 14
red_chilli_powder 5, turmeric 2, coriander_seed 5, cumin 3, oil_vegetable 120, tomato 250, dahi 150, water 400
> Grind the mince with roasted chana daal and spices, wrap each boiled egg in it and shallow-fry. Cook onion, tomato, yogurt and spices into a gravy, add the koftas and simmer. Serve halved.

@ mirch_ka_salan | Mirch ka salan | مرچوں کا سالن | vegetables | dish | serves=6 | serving=1 small bowl | cooked=850
green_chilli 250, peanuts_roasted 50, sesame 25, coconut_dry 25, onion 150, tamarind 30, oil_vegetable 80
ginger 10, garlic 10, cumin 3, mustard_seed 3, turmeric 2, red_chilli_powder 3, salt 8, water 400
> Fry slit large green chillies briefly. Roast and grind peanuts, sesame and coconut with onion into a paste, cook it in oil with the spices, add tamarind water and simmer the chillies in it until thick.

@ mutton_kunna | Mutton kunna | مٹن کنہ | dishes | dish | serves=6 | serving=1 bowl | cooked=1700
mutton_raw 1000, oil_vegetable 150, onion 300, dahi 150, ginger 30, garlic 30, red_chilli_powder 10
turmeric 3, coriander_seed 6, salt 15, atta_wholewheat 20, water 800
> Cook mutton with onion, ginger, garlic, yogurt and spices in a clay pot on very low heat until tender, thicken the gravy with a little flour mixed in water and simmer until glossy.

@ daal_tarka | Masoor daal (tarka daal) | مسور کی دال | pulses | dish | serves=5 | serving=1 bowl | cooked=1100
masoor_raw 250, water 1000, salt 8, turmeric 2, red_chilli_powder 3, tomato 100, oil_vegetable 50
onion 80, garlic 15, cumin 3, green_chilli 10, coriander_leaves 10
> Boil the washed lentils with salt, turmeric, chilli and tomato until soft. Fry onion, garlic and cumin in oil until golden and pour the tarka over the daal. Finish with green chilli and coriander.

@ sweet_lassi | Meethi lassi | میٹھی لسی | beverages | beverage | serves=2 | serving=1 glass | cooked=530
dahi 300, milk_whole 100, sugar 30, water 100
> Blend yogurt with milk, sugar and chilled water until frothy.

@ mango_lassi | Mango lassi | مینگو لسی | beverages | beverage | serves=2 | serving=1 glass | cooked=570
dahi 250, mango 200, milk_whole 100, sugar 20
> Blend ripe mango with yogurt, milk and sugar until smooth.

# ===== 2026-12-24 expansion: Pakistani dishes missing from the data (owner asked for complete coverage) =====
# Typical home quantities; fried items count only absorbed oil, syrup sweets only the syrup taken up.

# --- rice
@ hyderabadi_biryani | Hyderabadi mutton biryani | حیدرآبادی بریانی | rice | dish | serves=10 | serving=1 plate | cooked=4700
mutton_raw 900, rice_basmati_raw 1000, oil_vegetable 200, ghee 50, onion 500, dahi 400, tomato 100, ginger 30, garlic 30
green_chilli 20, salt 25, red_chilli_powder 10, turmeric 3, cumin 5, cardamom 3, mint_leaves 20, coriander_leaves 20
lemon_juice 30, saffron 0.5, milk_whole 100, water 1900
> Marinate the mutton in yogurt, fried onion, ginger-garlic and spices and cook it until tender. Layer half-boiled rice over it with mint, coriander, saffron milk and lemon, seal and steam on low heat.

@ prawn_biryani | Prawn biryani | جھینگا بریانی | rice | dish | serves=10 | serving=1 plate | cooked=4400
prawns_raw 800, rice_basmati_raw 1000, oil_vegetable 220, onion 400, tomato 400, dahi 200, ginger 25, garlic 25
green_chilli 20, salt 22, red_chilli_powder 10, turmeric 3, coriander_seed 6, cumin 5, mint_leaves 15, coriander_leaves 15
lemon_juice 20, water 1800
> Cook a thick tomato-yogurt masala, add the prawns for a few minutes only, then layer with par-boiled rice, herbs and lemon and steam.

@ fish_biryani | Fish biryani | مچھلی بریانی | rice | dish | serves=10 | serving=1 plate | cooked=4400
fish_snapper 800, rice_basmati_raw 1000, oil_vegetable 220, onion 400, tomato 400, dahi 200, ginger 25, garlic 25
green_chilli 20, salt 22, red_chilli_powder 10, turmeric 3, coriander_seed 6, cumin 5, mint_leaves 15, coriander_leaves 15
lemon_juice 20, water 1800
> Lightly fry marinated fish pieces, set aside, and cook the masala. Layer the fish and masala with par-boiled rice and herbs and steam gently so the fish stays whole.

@ aloo_biryani | Aloo biryani | آلو بریانی | rice | dish | serves=10 | serving=1 plate | cooked=4400
potato_raw 800, rice_basmati_raw 1000, oil_vegetable 200, onion 400, tomato 400, dahi 250, ginger 25, garlic 25
green_chilli 20, salt 22, red_chilli_powder 10, turmeric 3, coriander_seed 6, cumin 5, mint_leaves 15, coriander_leaves 15
lemon_juice 20, water 1800
> Cook potato chunks in a spiced tomato-yogurt masala, layer with par-boiled rice and herbs and steam.

@ mutton_yakhni_pulao | Mutton yakhni pulao | مٹن یخنی پلاؤ | rice | dish | serves=10 | serving=1 plate | cooked=4300
mutton_raw 1000, rice_basmati_raw 1000, oil_vegetable 150, ghee 50, onion 300, dahi 150, ginger 25, garlic 25, salt 22
fennel 8, coriander_seed 10, cumin 5, black_pepper 4, cinnamon 3, cloves 2, cardamom 3, bay_leaf 1, green_chilli 15, water 3000
> Simmer the mutton with whole spices, ginger and garlic into a rich stock. Fry onion, add the meat and yogurt, pour in measured stock and cook the soaked rice in it until dry, then steam.

@ bannu_pulao | Bannu beef pulao | بنوں پلاؤ | rice | dish | serves=10 | serving=1 plate | cooked=4800
beef_raw 1500, rice_basmati_raw 1000, oil_vegetable 120, ghee 100, onion 200, garlic 30, ginger 20, salt 25
black_pepper 5, cumin 5, water 3500
> Boil large beef pieces with garlic, ginger and salt for a long time into a strong stock. Fry onion in ghee, add the meat and stock, cook the rice in it and steam. The dish is meat-heavy by design.

@ kofta_pulao | Kofta pulao | کوفتہ پلاؤ | rice | dish | serves=10 | serving=1 plate | cooked=4300
beef_mince_raw 600, rice_basmati_raw 1000, oil_vegetable 180, onion 350, dahi 150, besan 30, ginger 25, garlic 25, salt 22
cumin 5, coriander_seed 8, black_pepper 3, cinnamon 2, cloves 2, green_chilli 15, water 2400
> Shape small koftas from spiced mince and roasted gram flour and poach them in a light yogurt stock. Cook the rice in the stock with whole spices, place the koftas on top and steam.

@ moong_khichdi | Moong daal khichdi | مونگ کی کھچڑی | rice | dish | serves=6 | serving=1 bowl | cooked=1800
rice_basmati_raw 300, moong_raw 200, ghee 40, salt 8, turmeric 2, cumin 3, water 1500
> Wash rice and moong together and cook them soft with water, salt and turmeric. Finish with a cumin tarka in ghee.

@ masala_khichdi | Masala khichdi | مسالہ کھچڑی | rice | dish | serves=7 | serving=1 bowl | cooked=2500
rice_basmati_raw 300, masoor_raw 150, moong_raw 100, oil_vegetable 60, onion 150, tomato 150, potato_raw 150, peas_green 100
ginger 10, garlic 10, green_chilli 10, salt 10, red_chilli_powder 3, turmeric 2, cumin 3, water 1600
> Fry onion, tomato and spices, add the vegetables, rice and lentils and cook with water until soft and porridge-like.

@ jeera_rice | Jeera rice | زیرہ چاول | rice | dish | serves=6 | serving=1 plate | cooked=1400
rice_basmati_raw 500, ghee 40, cumin 8, salt 8, bay_leaf 1, water 900
> Crackle cumin and bay leaf in ghee, add soaked rice, water and salt and cook covered until fluffy.

@ tahiri | Tahiri | تہری | rice | dish | serves=6 | serving=1 plate | cooked=2100
rice_basmati_raw 500, potato_raw 300, peas_green 150, oil_vegetable 80, onion 150, tomato 100, ginger 10, garlic 10
green_chilli 10, salt 12, red_chilli_powder 4, turmeric 3, cumin 3, water 950
> Fry onion and spices, add potatoes and peas, then the soaked rice and water, and cook until dry; it is a yellow vegetable pulao.

@ fish_pulao | Fish pulao | مچھلی پلاؤ | rice | dish | serves=9 | serving=1 plate | cooked=3900
fish_snapper 700, rice_basmati_raw 1000, oil_vegetable 150, onion 300, ginger 20, garlic 25, salt 22, cumin 5
coriander_seed 8, black_pepper 4, green_chilli 15, dahi 100, water 1900
> Make a light stock with fish trimmings and whole spices, fry onion, cook the rice in the stock and steam it with lightly fried fish pieces on top.

@ makhni_biryani | Makhni biryani | مکھنی بریانی | rice | dish | serves=10 | serving=1 plate | cooked=4700
chicken_meat_raw 900, rice_basmati_raw 1000, butter 100, oil_vegetable 150, tomato 600, cream 150, dahi 200, onion 300
ginger 25, garlic 25, salt 24, red_chilli_powder 8, cumin 4, coriander_seed 6, water 1800
> Cook chicken in a buttery tomato-cream (makhni) masala and layer it with par-boiled rice, then steam.

@ ghee_rice | Ghee rice (makhni chawal) | گھی والے چاول | rice | dish | serves=6 | serving=1 plate | cooked=1450
rice_basmati_raw 500, ghee 80, onion 80, cumin 4, cloves 1, cardamom 2, salt 8, water 900
> Fry sliced onion and whole spices in ghee, add rice, water and salt and cook covered until done.

# --- breads
@ lachha_paratha | Lachha paratha | لچھا پراٹھا | breads | bread | serves=4 | serving=1 paratha | cooked=520
atta_wholewheat 300, ghee 60, ghee 40, salt 5, water 180
> Roll the dough thin, spread ghee, pleat and coil it, roll again and cook on a tawa with more ghee until the layers are crisp.

@ roghni_naan | Roghni naan | روغنی نان | breads | bread | serves=5 | serving=1 naan | cooked=820
maida 500, milk_whole 150, dahi 50, yeast 7, sugar 15, salt 8, oil_vegetable 30, egg_whole 50, sesame 15, water 120
> Knead a soft enriched dough with milk, yogurt and yeast and let it rise. Shape oval naans, brush with egg and oil, sprinkle sesame and bake in a hot tandoor or oven.

@ bhatura | Bhatura | بھٹورا | breads | bread | serves=6 | serving=1 bhatura | cooked=590
maida 300, dahi 80, suji 30, sugar 5, salt 5, baking_powder 3, oil_vegetable 15, water 80, oil_vegetable 90
> Knead a soft dough with yogurt and semolina, rest it, roll ovals and deep-fry until puffed. The second oil amount is what the bhaturas absorb.

@ chur_chur_naan | Chur chur naan | چور چور نان | breads | bread | serves=4 | serving=1 naan | cooked=650
maida 400, dahi 60, milk_whole 100, salt 6, sugar 10, baking_powder 4, butter 60, water 100
> Roll the dough with butter into layers, bake until crisp and crush lightly with more butter before serving.

@ khamiri_roti | Khamiri roti | خمیری روٹی | breads | bread | serves=5 | serving=1 roti | cooked=580
atta_wholewheat 400, yeast 5, sugar 8, salt 6, water 260
> Leaven a whole-wheat dough with yeast, rest until risen and bake thick rotis on a tawa or in a tandoor.

@ rumali_roti | Rumali roti | رومالی روٹی | breads | bread | serves=8 | serving=1 roti | cooked=560
maida 250, atta_wholewheat 150, salt 5, oil_vegetable 10, milk_whole 100, water 140
> Stretch a soft dough paper-thin and cook it briefly on an upturned hot karahi, then fold it like a handkerchief.

@ kandahari_naan | Kandahari naan | قندھاری نان | breads | bread | serves=4 | serving=1 large naan | cooked=880
maida 600, yeast 7, sugar 10, salt 10, oil_vegetable 20, water 360
> Make a slack yeasted dough, shape long naans with grooves and bake in a very hot tandoor.

@ baqarkhani | Baqarkhani | باقرخانی | breads | bread | serves=8 | serving=1 piece | cooked=520
maida 300, ghee 120, sugar 30, milk_whole 100, salt 3, sesame 10, water 40
> Laminate a ghee-rich dough into many thin layers, roll into rounds, prick, top with sesame and bake until flaky.

# --- meat dishes
@ chicken_salan | Chicken salan (chicken shorba) | چکن سالن | dishes | dish | serves=6 | serving=1 bowl | cooked=2000
chicken_meat_raw 1000, oil_vegetable 150, onion 300, tomato 300, ginger 20, garlic 20, salt 15, red_chilli_powder 8
turmeric 3, coriander_seed 6, curry_powder 6, water 600
> Brown onion, add ginger-garlic, chicken and tomatoes with spices and bhunao until the oil separates. Add water and simmer to an everyday thin gravy.

@ aloo_chicken | Aloo chicken | آلو مرغی | dishes | dish | serves=6 | serving=1 bowl | cooked=2300
chicken_meat_raw 800, potato_raw 500, oil_vegetable 150, onion 250, tomato 250, ginger 15, garlic 15, salt 15
red_chilli_powder 8, turmeric 3, coriander_seed 5, curry_powder 5, water 700
> Cook chicken in an onion-tomato masala, add potato chunks and water and simmer until both are tender.

@ kaddu_gosht | Kaddu gosht | کدو گوشت | dishes | dish | serves=6 | serving=1 bowl | cooked=1900
mutton_raw 600, pumpkin 700, oil_vegetable 150, onion 200, tomato 200, ginger 15, garlic 15, salt 14
red_chilli_powder 7, turmeric 3, coriander_seed 5, fenugreek_seed 2, water 400
> Cook the mutton in masala until nearly tender, add pumpkin and simmer until it softens into the gravy.

@ chanay_gosht | Chanay gosht | چنے گوشت | dishes | dish | serves=7 | serving=1 bowl | cooked=2300
beef_raw 600, chana_raw 250, oil_vegetable 170, onion 250, tomato 250, ginger 15, garlic 15, salt 16
red_chilli_powder 8, turmeric 3, coriander_seed 6, curry_powder 6, water 1300
> Soak the chickpeas overnight. Cook meat and chickpeas together in a spiced masala with water until both are soft.

@ dum_ka_keema | Dum ka keema | دم کا قیمہ | dishes | dish | serves=6 | serving=1 bowl | cooked=1450
beef_mince_raw 1000, oil_vegetable 150, onion 300, dahi 200, ginger 25, garlic 25, green_chilli 20, salt 15
red_chilli_powder 8, cumin 4, coriander_seed 6, curry_powder 5
> Marinate mince with yogurt, fried onion and spices, cook it covered on low heat and finish with a coal smoke (dum).

@ tala_hua_gosht | Tala hua gosht | تلا ہوا گوشت | dishes | dish | serves=6 | serving=1 plate | cooked=1150
beef_raw 1000, oil_vegetable 120, ginger 25, garlic 25, salt 15, red_chilli_powder 10, turmeric 3, cumin 5
coriander_seed 6, black_pepper 4, lemon_juice 20, water 600
> Boil the meat with ginger-garlic and spices until tender and dry, then fry it in oil until browned and crisp at the edges. Only the oil the meat keeps is counted.

@ kata_kat | Kata kat | کٹا کٹ | dishes | dish | serves=5 | serving=1 plate | cooked=1250
lamb_kidney 300, lamb_liver 200, lamb_heart 200, lamb_brain 200, butter 80, oil_vegetable 80, tomato 300, onion 150
green_chilli 30, ginger 20, garlic 20, salt 12, red_chilli_powder 6, cumin 4, coriander_seed 5, black_pepper 3
> Chop kidney, liver, heart and brain on a large tawa with butter, tomatoes and spices, beating with metal spatulas until it comes together.

@ mutton_chops | Mutton chops (masala champ) | مٹن چانپ | bbq | dish | serves=5 | serving=1 plate | cooked=880
lamb_rib_roasted 700, dahi 100, oil_vegetable 40, ginger 20, garlic 20, lemon_juice 30, salt 12, red_chilli_powder 8
cumin 4, curry_powder 5
> Marinate chops in yogurt, lemon and spices for some hours, then grill until cooked through and charred. The meat is weighed cooked (USDA roasted values), so fat lost on the grill is not counted.

@ magaz_masala | Magaz masala (brain masala) | مغز مسالہ | dishes | dish | serves=4 | serving=1 bowl | cooked=900
lamb_brain 600, oil_vegetable 100, onion 150, tomato 200, ginger 15, garlic 15, green_chilli 15, salt 8
red_chilli_powder 5, turmeric 2, coriander_seed 4, cumin 3
> Blanch the brains, then cook them gently in an onion-tomato masala, breaking them into pieces.

@ gurda_masala | Gurda masala (kidney) | گردہ مسالہ | dishes | dish | serves=4 | serving=1 bowl | cooked=880
lamb_kidney 600, oil_vegetable 100, onion 150, tomato 200, ginger 15, garlic 15, green_chilli 15, salt 8
red_chilli_powder 5, turmeric 2, coriander_seed 4, cumin 3
> Clean and slice the kidneys and cook them quickly in a thick onion-tomato masala.

@ dil_masala | Dil masala (heart) | دل مسالہ | dishes | dish | serves=5 | serving=1 bowl | cooked=950
lamb_heart 700, oil_vegetable 100, onion 150, tomato 200, ginger 15, garlic 15, green_chilli 15, salt 9
red_chilli_powder 5, turmeric 2, coriander_seed 4, cumin 3
> Cube the heart and cook it in masala with a little water until tender, then dry it off.

@ reshmi_handi | Reshmi handi | ریشمی ہانڈی | dishes | dish | serves=6 | serving=1 bowl | cooked=1650
chicken_breast_raw 1000, oil_vegetable 80, butter 40, cream 200, dahi 200, onion 150, cashews 50, ginger 20, garlic 20
green_chilli 20, salt 12, black_pepper 4, cumin 3, cardamom 2, milk_whole 150
> Cook boneless chicken in a white gravy of yogurt, onion-cashew paste, cream and mild spices until silky.

@ murgh_musallam | Murgh musallam | مرغ مسلم | dishes | dish | serves=6 | serving=1 portion | cooked=1800
chicken_whole_raw 1100, dahi 250, oil_vegetable 150, onion 300, tomato 150, almonds 30, ginger 20, garlic 20, salt 14
red_chilli_powder 8, cumin 4, coriander_seed 6, cardamom 2, egg_boiled 100
> Marinate a whole chicken, brown it, then cook it in a rich almond-onion gravy and serve with boiled eggs.

@ pasanda | Pasanda | پسندے | dishes | dish | serves=6 | serving=1 bowl | cooked=1700
beef_lean_raw 1000, dahi 250, oil_vegetable 150, onion 300, almonds 40, ginger 20, garlic 20, salt 14
red_chilli_powder 8, coriander_seed 6, cumin 4, cream 100, water 300
> Flatten thin slices of meat, marinate in yogurt and spices and cook slowly in an almond-onion gravy.

@ tangdi_kebab | Tangdi kebab | ٹنگڑی کباب | bbq | dish | serves=8 | serving=1 drumstick | cooked=820
chicken_drumstick_roasted 560, dahi 200, oil_vegetable 40, ginger 20, garlic 20, lemon_juice 30, salt 12, red_chilli_powder 8
cumin 4, coriander_seed 5, curry_powder 5
> Score the drumsticks, marinate in spiced yogurt and grill or bake until charred and cooked through. The meat is weighed cooked (USDA roasted values).

@ kakori_kebab | Kakori kebab | کاکوری کباب | bbq | dish | serves=10 | serving=1 kebab | cooked=1000
lamb_mince_cooked 700, ghee 60, onion 150, ginger 20, garlic 20, besan 40, cream 50, salt 12, red_chilli_powder 6
cardamom 2, cloves 1, nutmeg 1, mace 1, black_pepper 3
> Grind the mince very fine with fried onion, roasted gram flour, cream and aromatic spices, mould onto skewers and grill. The meat is weighed cooked (USDA broiled lamb mince), so fat lost on the grill is not counted.

@ afghani_boti | Afghani boti | افغانی بوٹی | bbq | dish | serves=6 | serving=1 plate | cooked=1000
lamb_leg_roasted 700, dahi 200, cream 80, oil_vegetable 40, ginger 20, garlic 20, lemon_juice 30, salt 12, black_pepper 6, cumin 4
> Marinate cubes in cream, yogurt, lemon and black pepper and grill them over coals. The meat is weighed cooked (USDA roasted lamb leg).

@ afghani_seekh | Afghani seekh kebab (lamb) | افغانی سیخ کباب | bbq | dish | serves=9 | serving=1 kebab | cooked=900
lamb_mince_cooked 700, onion 150, ginger 15, garlic 15, green_chilli 15, salt 12, black_pepper 4, cumin 4, coriander_seed 5
coriander_leaves 15, ghee 30
> Mix lamb mince with onion, herbs and mild spices, press onto skewers and grill, basting with ghee. The meat is weighed cooked (USDA broiled lamb mince).

@ peshawari_chicken_tikka | Peshawari chicken tikka | پشاوری چکن تکہ | bbq | dish | serves=5 | serving=1 plate | cooked=900
chicken_meat_raw 1000, dahi 150, lemon_juice 30, salt 12, black_pepper 5, red_chilli_powder 6, garlic 15, ginger 15, oil_vegetable 20
> Marinate chicken pieces simply in yogurt, lemon, salt and pepper and grill over coals.

@ chicken_shashlik | Chicken shashlik | چکن شاشلک | dishes | dish | serves=5 | serving=1 plate | cooked=1450
chicken_breast_raw 800, capsicum 250, onion 250, tomato 200, oil_vegetable 60, soy_sauce 30, ketchup 80, chili_sauce 40
vinegar 20, salt 8, black_pepper 4, garlic 15
> Stir-fry chicken cubes with capsicum, onion and tomato and coat them in a tangy ketchup, soy and chilli sauce.

# --- fish and seafood
@ prawn_masala | Prawn masala (Karachi prawn curry) | جھینگا مسالہ | dishes | dish | serves=5 | serving=1 bowl | cooked=1300
prawns_raw 800, oil_vegetable 120, onion 250, tomato 350, ginger 15, garlic 20, green_chilli 15, salt 12
red_chilli_powder 7, turmeric 3, coriander_seed 5, cumin 3, lemon_juice 15, coriander_leaves 15
> Cook a thick onion-tomato masala, add the prawns and cook only until they curl and turn pink.

@ fish_handi | Fish handi | فش ہانڈی | dishes | dish | serves=5 | serving=1 bowl | cooked=1400
fish_carp 800, oil_vegetable 120, onion 200, tomato 300, dahi 150, cream 50, ginger 15, garlic 20, green_chilli 20
salt 12, red_chilli_powder 6, turmeric 2, coriander_seed 5
> Make a creamy tomato-yogurt gravy in a handi and simmer boneless fish pieces in it briefly.

@ masala_fried_fish | Masala fried fish (Lahori / rohu) | مسالہ فرائیڈ فش | dishes | dish | serves=6 | serving=1 plate | cooked=950
fish_carp 1000, besan 60, oil_vegetable 120, lemon_juice 30, ginger 15, garlic 20, salt 14, red_chilli_powder 10
turmeric 3, cumin 3, coriander_seed 5
> Coat fish pieces in a spiced gram-flour batter and deep-fry until crisp. The oil amount is what the fish absorbs.

@ sindhi_fish_curry | Sindhi fish curry (palla) | سندھی مچھلی | dishes | dish | serves=5 | serving=1 bowl | cooked=1450
fish_shad 800, oil_vegetable 120, onion 200, tomato 300, tamarind 30, ginger 15, garlic 20, green_chilli 15, salt 12
red_chilli_powder 8, turmeric 3, coriander_seed 6, fenugreek_seed 2, water 300
> Cook a sour tamarind-tomato masala, add the fish and simmer gently with a little water.

@ prawn_tikka | Prawn tikka | جھینگا تکہ | bbq | dish | serves=4 | serving=1 skewer plate | cooked=600
prawns_raw 600, dahi 100, oil_vegetable 30, lemon_juice 20, ginger 10, garlic 15, salt 8, red_chilli_powder 6, cumin 3, coriander_seed 3
> Marinate large prawns in spiced yogurt and grill them quickly on skewers.

@ butter_garlic_prawns | Butter garlic prawns | بٹر گارلک جھینگے | dishes | dish | serves=3 | serving=1 plate | cooked=520
prawns_raw 500, butter 70, garlic 30, lemon_juice 20, black_pepper 2, salt 5, coriander_leaves 10, red_chilli_powder 2
> Sauté garlic in butter, toss the prawns until just cooked and finish with lemon and herbs.

# --- vegetables and lentils
@ tinday_masala | Tinday masala (apple gourd; bottle-gourd values used) | ٹینڈے | vegetables | dish | serves=5 | serving=1 bowl | cooked=1050
bottle_gourd 700, oil_vegetable 90, onion 120, tomato 150, ginger 10, garlic 10, green_chilli 10, salt 9
red_chilli_powder 4, turmeric 2, cumin 3, coriander_seed 4
> Cook peeled, quartered tinday in an onion-tomato masala until soft.

@ baghara_baingan | Baghara baingan | بگھارے بینگن | vegetables | dish | serves=6 | serving=1 bowl | cooked=1250
eggplant 800, oil_vegetable 150, onion 150, peanuts 50, sesame 30, coconut_dry 30, tamarind 30, ginger 15, garlic 15
green_chilli 15, salt 12, red_chilli_powder 6, turmeric 2, cumin 3, coriander_seed 5, mustard_seed 2, fenugreek_seed 1, water 300
> Fry small slit brinjals, then simmer them in a roasted peanut-sesame-coconut paste soured with tamarind and tempered with seeds.

@ besan_kadhi | Besan kadhi (without pakoras) | بیسن کی کڑھی | vegetables | dish | serves=5 | serving=1 bowl | cooked=1250
dahi 500, besan 60, oil_vegetable 40, water 800, salt 10, red_chilli_powder 4, turmeric 2, cumin 2, mustard_seed 2, fenugreek_seed 1
> Whisk yogurt with gram flour and water, simmer slowly until thick and finish with a seed tarka.

@ achari_aloo | Achari aloo | اچاری آلو | vegetables | dish | serves=5 | serving=1 bowl | cooked=1050
potato_boiled 800, oil_vegetable 100, onion 100, tomato 150, mustard_seed 3, fennel 3, nigella_like_poppy 2
fenugreek_seed 2, cumin 3, salt 10, red_chilli_powder 6, turmeric 2, vinegar 15, lemon_juice 10, green_chilli 15
> Temper pickling seeds in oil, add onion and tomato, then the boiled potatoes, and finish sour with vinegar and lemon.

@ arvi_fry | Arvi fry | اروی فرائی | vegetables | dish | serves=4 | serving=1 plate | cooked=700
arvi 700, oil_vegetable 100, salt 8, red_chilli_powder 5, turmeric 2, cumin 2, coriander_seed 4, lemon_juice 10
> Boil and slice taro, toss in spices and shallow-fry until crisp outside.

@ gajar_matar | Gajar matar | گاجر مٹر | vegetables | dish | serves=5 | serving=1 bowl | cooked=850
carrot 500, peas_green 300, oil_vegetable 70, onion 100, ginger 10, salt 8, red_chilli_powder 4, turmeric 2, cumin 3, coriander_seed 3
> Stir-fry diced carrots and peas with onion and spices and cook covered until tender.

@ aloo_gajar_matar | Aloo gajar matar | آلو گاجر مٹر | vegetables | dish | serves=6 | serving=1 bowl | cooked=1150
potato_raw 300, carrot 300, peas_green 250, oil_vegetable 80, onion 120, tomato 120, ginger 10, garlic 10, salt 10
red_chilli_powder 5, turmeric 2, cumin 3, coriander_seed 4, water 150
> Cook potato, carrot and peas together in a light tomato masala until tender.

@ sabut_masoor | Sabut masoor daal | ثابت مسور کی دال | pulses | dish | serves=6 | serving=1 bowl | cooked=1600
lentils_green_raw 300, oil_vegetable 80, onion 150, tomato 150, ginger 10, garlic 15, green_chilli 10, salt 9
red_chilli_powder 5, turmeric 2, cumin 3, water 1300
> Pressure-cook whole brown lentils, then add an onion-tomato masala and simmer until thick.

@ daal_fry | Daal fry (dhaba style) | دال فرائی | pulses | dish | serves=6 | serving=1 bowl | cooked=1350
masoor_raw 150, chana_dal_raw 100, oil_vegetable 70, ghee 20, onion 100, tomato 120, garlic 15, ginger 10, green_chilli 10
salt 9, red_chilli_powder 4, turmeric 2, cumin 3, water 1100
> Boil the lentils soft, then fry them with onion, tomato and a garlic-cumin tarka in ghee.

@ saag_paneer | Saag paneer | ساگ پنیر | vegetables | dish | serves=6 | serving=1 bowl | cooked=1300
mustard_greens 500, spinach 300, f_paneer 250, ghee 60, oil_vegetable 20, onion 100, garlic 20, ginger 15, green_chilli 15
corn_flour 30, salt 10, red_chilli_powder 3, water 300
> Cook mustard greens and spinach until soft, blend coarsely with maize flour, then add fried paneer cubes and a garlic tarka.

@ matar_chaat_kulcha | White peas (matar) for kulcha | کلچے والے مٹر | pulses | dish | serves=5 | serving=1 bowl | cooked=1150
peas_dry 250, oil_vegetable 50, onion 100, tomato 100, tamarind 20, salt 8, red_chilli_powder 3, cumin 3, coriander_seed 3, water 900
> Soak and boil dried white peas soft and season them with onion, tomato, tamarind and roasted spices.

@ hara_bhara_kebab | Hara bhara kebab | ہرا بھرا کباب | snacks | snack | serves=12 | serving=1 kebab | cooked=830
spinach 300, peas_green 200, potato_boiled 300, besan 50, ginger 10, green_chilli 10, salt 6, cumin 3
red_chilli_powder 2, coriander_leaves 15, oil_vegetable 70
> Mash blanched spinach and peas with potato and gram flour, shape patties and shallow-fry. The oil amount is what they absorb.

@ sindhi_seyal_mani | Sindhi seyal mani (leftover roti in masala) | سیال مانی | breakfast | dish | serves=3 | serving=1 plate | cooked=600
atta_wholewheat 200, water 120, oil_vegetable 40, onion 100, tomato 150, green_chilli 10, garlic 10, salt 5
red_chilli_powder 3, turmeric 1, coriander_leaves 10, water 150
> Tear leftover rotis and simmer them briefly in a garlicky tomato-onion masala until they soak it up.

@ hunza_dowdo | Hunza dowdo (noodle soup) | ہنزہ داؤدو | soups | dish | serves=5 | serving=1 bowl | cooked=1800
atta_wholewheat 150, water 80, chicken_meat_raw 200, spinach 100, onion 80, tomato 80, garlic 10, salt 8, black_pepper 3
oil_vegetable 20, water 1300, coriander_leaves 10
> Cut a stiff whole-wheat dough into small noodles and cook them in a meat and vegetable broth until thick.

@ chicken_manchow_soup | Chicken manchow soup | چکن مانچاؤ سوپ | soups | dish | serves=5 | serving=1 bowl | cooked=1600
chicken_meat_raw 200, cabbage 80, carrot 60, capsicum 50, garlic 15, ginger 10, soy_sauce 30, vinegar 15, cornflour 30
egg_whole 50, oil_vegetable 20, water 1200, spring_onion 20, black_pepper 2, maida 30, oil_vegetable 15
> Stir-fry chopped vegetables and chicken with garlic and ginger, add stock, soy and vinegar, thicken with cornflour and top with crisp fried noodles.

# --- snacks and street food
@ palak_pakora | Palak pakora | پالک پکوڑا | snacks | snack | serves=6 | serving=1 plate (5 pieces) | cooked=620
spinach 200, besan 200, cornflour 20, onion 50, green_chilli 10, salt 6, red_chilli_powder 3, cumin 2, coriander_seed 2
baking_soda 1, water 150, oil_vegetable 110
> Coat spinach leaves in a spiced gram-flour batter and deep-fry until crisp. The oil amount is what the pakoras absorb.

@ onion_pakora | Onion pakora | پیاز کے پکوڑے | snacks | snack | serves=7 | serving=1 plate (5 pieces) | cooked=680
onion 400, besan 200, green_chilli 10, coriander_leaves 10, salt 6, red_chilli_powder 3, cumin 2, baking_soda 1, water 120, oil_vegetable 120
> Mix sliced onions into a thick spiced gram-flour batter, drop small clusters into hot oil and fry crisp. The oil amount is what they absorb.

@ bread_pakora | Bread pakora | بریڈ پکوڑا | snacks | snack | serves=8 | serving=1 piece | cooked=760
bread_white 200, potato_boiled 250, besan 120, oil_vegetable 120, green_chilli 10, coriander_leaves 10, salt 6
red_chilli_powder 3, cumin 2, water 120
> Sandwich spiced mashed potato between bread slices, dip in gram-flour batter and deep-fry. The oil amount is what they absorb.

@ aloo_chaat | Aloo chaat | آلو چاٹ | snacks | snack | serves=5 | serving=1 plate | cooked=860
potato_boiled 600, tamarind 30, sugar 25, lemon_juice 15, onion 80, tomato 80, green_chilli 10, coriander_leaves 10
salt 8, cumin 3, red_chilli_powder 3, oil_vegetable 20
> Toss boiled potato cubes with tamarind chutney, onion, tomato, lemon and chaat spices.

@ papri_chaat | Papri chaat | پاپڑی چاٹ | snacks | snack | serves=5 | serving=1 plate | cooked=1080
maida 150, oil_vegetable 20, oil_vegetable 60, water 60, salt 3, chana_cooked 200, potato_boiled 200, dahi 300, sugar 15
tamarind 30, onion 60, salt 6, red_chilli_powder 3, cumin 3, coriander_leaves 10
> Fry crisp flour wafers (papri) and top them with chickpeas, potatoes, sweetened yogurt, tamarind chutney and spices. The second oil amount is what the papri absorbs.

@ dahi_puri | Dahi puri | دہی پوری | snacks | snack | serves=4 | serving=1 plate (6 puris) | cooked=920
maida 100, suji 30, oil_vegetable 45, water 50, potato_boiled 150, chana_cooked 100, dahi 300, sugar 15, tamarind 25
besan 30, oil_vegetable 15, onion 40, salt 5, cumin 3, red_chilli_powder 2
> Fill crisp puri shells with potato and chickpeas, pour over sweet yogurt and tamarind chutney and sprinkle sev. Oil amounts are what the puris and sev absorb.

@ bhel_puri | Bhel puri | بھیل پوری | snacks | snack | serves=4 | serving=1 plate | cooked=660
puffed_rice 150, besan 50, oil_vegetable 25, potato_boiled 150, onion 80, tomato 80, peanuts_roasted 40, tamarind 30
sugar 20, green_chilli 10, coriander_leaves 15, lemon_juice 15, salt 5
> Toss puffed rice with sev, potato, onion, tomato, peanuts and tamarind chutney just before eating.

@ dahi_phulki | Dahi phulki | دہی پھلکی | snacks | snack | serves=5 | serving=1 bowl | cooked=820
besan 150, baking_soda 1, water 120, oil_vegetable 60, dahi 500, sugar 10, salt 8, red_chilli_powder 3, cumin 3
> Fry small gram-flour fritters, soak them in water, squeeze and add to spiced yogurt. The oil amount is what they absorb.

@ anda_shami_burger | Anda shami burger | انڈا شامی برگر | fast_food | dish | serves=4 | serving=1 burger | cooked=870
bun 176, beef_lean_raw 200, chana_dal_raw 50, onion 40, egg_whole 25, oil_vegetable 40, egg_whole 200, oil_vegetable 20
ketchup 40, mayonnaise 30, cabbage 60, onion 40, cucumber 40
> Fry a shami kebab and an egg dipped in egg, place them in a toasted bun with chutney, cabbage, onion and cucumber.

@ kachori_daal | Kachori (moong daal) | دال کچوری | snacks | snack | serves=10 | serving=1 kachori | cooked=720
maida 300, oil_vegetable 50, salt 5, water 110, moong_raw 150, oil_vegetable 20, cumin 3, fennel 3, red_chilli_powder 3
coriander_seed 1, oil_vegetable 130
> Fill rounds of short dough with a spiced moong paste, flatten and fry slowly until puffed and crisp. The last oil amount is what they absorb.

@ namak_pare | Namak pare | نمک پارے | snacks | snack | serves=9 | serving=1 small bowl | cooked=470
maida 300, oil_vegetable 50, salt 6, cumin 3, water 110, oil_vegetable 90
> Roll a stiff salted dough, cut into diamonds and deep-fry slowly until crisp. The second oil amount is what they absorb.

@ mathri | Mathri | مٹھری | snacks | snack | serves=15 | serving=1 mathri | cooked=470
maida 300, ghee 70, salt 6, black_pepper 3, cumin 3, water 100, oil_vegetable 70
> Make a short ghee dough, roll thick rounds, prick and fry slowly until crisp and pale golden. The oil amount is what they absorb.

@ nimko_mix | Nimko (namkeen mix) | نمکو | snacks | snack | serves=16 | serving=1 small bowl | cooked=780
besan 300, oil_vegetable 20, chana_dal_raw 150, peanuts 100, cornflakes 50, salt 10, red_chilli_powder 6, turmeric 2
water 150, oil_vegetable 180
> Press gram-flour dough into sev and fry it with soaked lentils and peanuts, then mix with cornflakes and spice. The second oil amount is what the mix absorbs.

@ chicken_cheese_ball | Chicken cheese balls | چکن چیز بالز | snacks | snack | serves=20 | serving=1 ball | cooked=1000
chicken_mince 400, potato_boiled 300, cheese_mozzarella 150, bread_crumbs 80, egg_whole 100, salt 6, black_pepper 3
red_chilli_powder 3, oil_vegetable 120
> Wrap cheese in seasoned chicken-potato mix, coat in egg and crumbs and deep-fry golden. The oil amount is what they absorb.

@ vegetable_manchurian | Vegetable manchurian | ویجیٹیبل منچورین | dishes | dish | serves=5 | serving=1 bowl | cooked=1150
cabbage 300, carrot 150, capsicum 100, cornflour 80, maida 50, oil_vegetable 100, soy_sauce 40, ketchup 60
chili_sauce 40, vinegar 15, garlic 25, ginger 15, spring_onion 40, cornflour 15, sugar 10, oil_vegetable 30, water 300
> Fry balls of grated vegetables bound with flour, then simmer them in a glossy soy-chilli-ketchup sauce. The first oil amount is what the balls absorb.

@ chicken_manchurian | Chicken manchurian | چکن منچورین | dishes | dish | serves=5 | serving=1 bowl | cooked=1350
chicken_breast_raw 600, egg_whole 50, cornflour 60, oil_vegetable 80, capsicum 150, onion 100, soy_sauce 40, ketchup 80
chili_sauce 40, vinegar 15, garlic 20, ginger 15, sugar 10, oil_vegetable 30, cornflour 15, water 300
> Fry battered chicken pieces, then toss them in a soy, ketchup and chilli sauce with capsicum and onion. The first oil amount is what the chicken absorbs.

@ anda_paratha_roll | Egg paratha roll | انڈا پراٹھا رول | fast_food | dish | serves=2 | serving=1 roll | cooked=420
atta_wholewheat 140, ghee 30, water 85, egg_whole 100, oil_vegetable 10, onion 60, mint_leaves 10, dahi 60, salt 4
> Cook a paratha, spread beaten egg on it on the tawa, then roll it up with onion and mint-yogurt chutney.

@ seekh_paratha_roll | Seekh kebab paratha roll | سیخ کباب پراٹھا رول | fast_food | dish | serves=3 | serving=1 roll | cooked=700
beef_mince_raw 300, onion 80, oil_vegetable 15, salt 5, red_chilli_powder 3, cumin 2, atta_wholewheat 200, ghee 50
water 120, dahi 60, mint_leaves 10
> Grill seekh kebabs and roll each in a hot paratha with onion and mint chutney.

@ bihari_boti_roll | Bihari boti roll | بہاری بوٹی رول | fast_food | dish | serves=4 | serving=1 roll | cooked=920
beef_raw 400, dahi 60, oil_vegetable 40, red_chilli_powder 5, garlic 10, ginger 5, onion 50, atta_wholewheat 250, ghee 60
water 150, mayonnaise 30, dahi 60
> Grill thin strips of beef marinated in Bihari spices and roll them in parathas with onion, garlic mayo and chutney.

@ pudina_chutney | Pudina chutney (mint-yogurt) | پودینے کی چٹنی | snacks | snack | serves=12 | serving=2 tbsp | cooked=360
mint_leaves 60, coriander_leaves 60, green_chilli 20, dahi 200, garlic 5, salt 4, lemon_juice 15
> Blend mint, coriander, chilli and garlic and stir into yogurt with salt and lemon.

@ bhunay_chanay | Bhunay chanay (roasted chickpeas) | بھنے چنے | snacks | snack | serves=20 | serving=1 small bowl | cooked=950
chana_raw 1000, salt 10
> Roast dried chickpeas in hot sand or a dry pan until crisp. Only a little moisture is lost.

@ dry_fruit_mix | Dry fruit mix (almonds, walnuts, raisins, apricots, pistachios) | میوہ مکس | snacks | snack | serves=20 | serving=1 handful | cooked=1000
almonds 250, walnuts 250, raisins 200, apricot_dried 150, pistachios 150
> A plain mix of common dry fruits, as sold in winter.

# --- sweets
@ lauki_halwa | Lauki halwa | لوکی کا حلوہ | sweets | sweet | serves=10 | serving=1 small bowl | cooked=1000
bottle_gourd 1000, milk_whole 500, sugar 200, ghee 80, milk_powder 80, almonds 30, cardamom 3
> Cook grated bottle gourd in milk until dry, add sugar, ghee and milk powder and stir until it leaves the pan.

@ habshi_halwa | Habshi halwa | حبشی حلوہ | sweets | sweet | serves=22 | serving=1 piece | cooked=1100
milk_whole 2000, sugar 300, ghee 150, atta_wholewheat 100, almonds 50, walnuts 40
> Reduce milk for hours with sprouted-wheat flour and sugar until it caramelises dark, then work in ghee and nuts.

@ sohan_halwa | Sohan halwa | سوہن حلوہ | sweets | sweet | serves=24 | serving=1 piece | cooked=1200
atta_wholewheat 150, milk_whole 1000, sugar 400, ghee 250, almonds 60, pistachios 40, cardamom 3
> Cook wheat flour, milk and sugar, stirring for a long time while adding ghee, until it sets into a firm, glossy slab with nuts.

@ anday_ka_halwa | Anday ka halwa | انڈے کا حلوہ | sweets | sweet | serves=8 | serving=1 small bowl | cooked=850
egg_whole 500, milk_whole 200, sugar 200, ghee 120, milk_powder 50, almonds 30, cardamom 3
> Beat eggs with milk and sugar and cook in ghee, stirring constantly until grainy and golden.

@ pista_barfi | Pista barfi | پستہ برفی | sweets | sweet | serves=20 | serving=1 piece | cooked=820
milk_powder 300, pistachios 150, sugar 250, ghee 50, milk_whole 150, water 100, cardamom 2
> Cook a sugar syrup with milk and milk powder until it thickens, stir in ground pistachios, set and cut.

@ imarti | Imarti | امرتی | sweets | sweet | serves=16 | serving=1 piece | cooked=800
mash_raw 250, water 150, oil_vegetable 120, sugar 300, water 150
> Pipe a whipped urad batter into flower shapes, fry and soak in syrup. Only the oil and syrup they take up are counted.

@ kalakand | Kalakand | قلاقند | sweets | sweet | serves=11 | serving=1 piece | cooked=550
milk_whole 2000, sugar 150, lemon_juice 20, cardamom 2
> Reduce milk with a touch of lemon until grainy and thick, add sugar, set and cut.

@ patisa | Patisa (sohan papdi) | پتیسہ | sweets | sweet | serves=26 | serving=1 piece | cooked=1040
besan 200, maida 200, ghee 200, sugar 400, water 150, cardamom 3, pistachios 20
> Roast flour in ghee, pull hot sugar syrup into it repeatedly until flaky threads form, press and cut.

@ balushahi | Balushahi | بالوشاہی | sweets | sweet | serves=14 | serving=1 piece | cooked=700
maida 300, ghee 80, dahi 60, baking_soda 2, water 50, ghee 80, sugar 200, water 80
> Shape rich short-dough rounds, fry them slowly in ghee and dip in thick syrup. Only the ghee and syrup they take up are counted.

@ panjiri | Panjiri | پنجیری | sweets | sweet | serves=18 | serving=1 small bowl | cooked=880
atta_wholewheat 300, ghee 200, sugar 200, almonds 60, cashews 40, coconut_dry 40, lotus_seeds 30, watermelon_seeds 30
fennel 5, cardamom 3
> Roast whole-wheat flour in ghee until fragrant and mix with sugar, fried nuts, makhanas and seeds.

@ malpura | Malpura | مالپوڑا | sweets | sweet | serves=8 | serving=1 piece | cooked=650
maida 200, milk_whole 250, sugar 30, fennel 3, cardamom 2, ghee 80, sugar 120, water 60
> Fry small rounds of fennel-scented milk batter in ghee and dip them in syrup. Only the ghee and syrup they take up are counted.

@ shakarpara | Shakarpara | شکرپارے | sweets | sweet | serves=11 | serving=1 small bowl | cooked=540
maida 300, ghee 60, sugar 100, water 90, oil_vegetable 80
> Knead flour with ghee and sugar water, cut into diamonds and fry slowly until crisp. The oil amount is what they absorb.

@ khoya_kheer | Khoya kheer | کھوئے والی کھیر | sweets | sweet | serves=8 | serving=1 bowl | cooked=1200
rice_basmati_raw 80, milk_whole 1500, milk_powder 100, sugar 150, almonds 30, pistachios 20, cardamom 3
> Simmer rice in milk for a long time until creamy, enrich with khoya (here milk powder), sweeten and add nuts.

@ zafrani_kheer | Zafrani kheer | زعفرانی کھیر | sweets | sweet | serves=8 | serving=1 bowl | cooked=1150
rice_basmati_raw 100, milk_whole 1500, sugar 150, saffron 1, almonds 30, cardamom 3
> Cook rice slowly in milk until thick and creamy and flavour with saffron and cardamom.

@ methi_ladoo | Methi ladoo | میتھی کے لڈو | sweets | sweet | serves=16 | serving=1 ladoo | cooked=640
atta_wholewheat 200, ghee 150, brown_sugar 200, fenugreek_seed 30, almonds 40, coconut_dry 30, ginger_powder 5
> Roast flour and ground fenugreek in ghee, mix with sugar, nuts and dry ginger and press into balls (brown sugar stands in for gur).

@ mango_kulfi | Mango kulfi | آم کی قلفی | sweets | sweet | serves=10 | serving=1 kulfi | cooked=950
milk_whole 1000, mango 300, sugar 120, milk_powder 60, cream 100, cardamom 2
> Reduce milk by half, cool, blend with mango pulp and cream and freeze in moulds.

@ pista_kulfi | Pista kulfi | پستہ قلفی | sweets | sweet | serves=10 | serving=1 kulfi | cooked=1000
milk_whole 1500, sugar 150, pistachios 60, milk_powder 60, cream 100, cardamom 2
> Reduce milk slowly until thick, sweeten, add ground pistachios and freeze in moulds.

@ gola_ganda | Gola ganda (shaved ice with syrup) | گولا گنڈا | sweets | sweet | serves=1 | serving=1 gola | cooked=350
water 250, sugar 40, water 40, milk_condensed 20
> Shaved ice packed onto a stick or cup and drenched in coloured sugar syrup, often with condensed milk.

@ cake_rusk | Cake rusk | کیک رس | sweets | sweet | serves=35 | serving=1 piece | cooked=700
maida 300, sugar 200, butter 150, egg_whole 200, baking_powder 6, vanilla_extract 3, milk_whole 50
> Bake a plain sponge cake, slice it and bake the slices again slowly until dry and crisp.

@ zeera_biscuit | Zeera biscuit | زیرہ بسکٹ | sweets | sweet | serves=56 | serving=1 biscuit | cooked=560
maida 300, butter 150, sugar 80, milk_powder 20, cumin 8, salt 4, baking_powder 4, milk_whole 50
> Rub butter into flour with sugar, salt and cumin, roll, cut small rounds and bake until crisp.

@ chai_rusk | Plain rusk (chai rusk) | رس | sweets | sweet | serves=64 | serving=1 rusk | cooked=640
maida 500, sugar 60, yeast 8, oil_vegetable 50, milk_powder 20, salt 6, water 280
> Bake a lightly sweet yeasted loaf, slice it and dry the slices in a slow oven until hard.

@ bun_maska | Bun maska | بن مسکہ | breakfast | bread | serves=1 | serving=1 bun with butter | cooked=59
bun 44, butter 15
> A soft bun split and spread with butter, served with tea.

# --- drinks
@ badam_doodh | Badam doodh (almond milk drink) | بادام دودھ | beverages | beverage | serves=4 | serving=1 glass | cooked=1050
milk_whole 1000, almonds 60, sugar 80, saffron 0.3, cardamom 2
> Simmer milk with ground almonds, sugar, saffron and cardamom and serve hot or chilled.

@ haldi_doodh | Haldi doodh (turmeric milk) | ہلدی دودھ | beverages | beverage | serves=1 | serving=1 glass | cooked=255
milk_whole 250, turmeric 3, sugar 10, ginger_powder 1
> Heat milk with turmeric, a pinch of dry ginger and a little sugar.

@ imli_aloo_bukhara | Imli aloo bukhara sherbet | املی آلو بخارا | beverages | beverage | serves=4 | serving=1 glass | cooked=1150
tamarind 60, prunes 40, sugar 100, water 1000, salt 2
> Soak tamarind and dried plums, strain, sweeten and chill. Straining removes some fibre, so the values are slightly high.

@ sardai | Sardai (thandai) | سردائی | beverages | beverage | serves=4 | serving=1 glass | cooked=950
milk_whole 800, almonds 40, fennel 10, poppy_seed 10, watermelon_seeds 15, black_pepper 1, cardamom 2, sugar 100
> Grind soaked almonds, melon seeds, poppy, fennel and pepper, mix into sweetened cold milk and strain.

# --- cafe dishes common in Pakistani cities
@ kunafa | Kunafa | کنافہ | sweets | sweet | serves=10 | serving=1 piece | cooked=1000
maida 250, water 120, butter 150, cheese_mozzarella 300, sugar 200, water 100, pistachios 30
> Toss shredded kataifi pastry with melted butter, layer it around a stretchy cheese filling, bake until golden and pour over syrup. Only the syrup it takes up is counted.

@ shakshuka | Shakshuka | شکشوکا | breakfast | dish | serves=3 | serving=1 portion (2 eggs) | cooked=1000
egg_whole 300, tomato 600, onion 150, capsicum 150, oil_olive 40, garlic 15, paprika 4, cumin 3, salt 6, red_chilli_powder 2
> Simmer onion, pepper and tomato with garlic and spices into a thick sauce, then poach the eggs in it.

@ overnight_oats | Overnight oats | اوور نائٹ اوٹس | breakfast | dish | serves=1 | serving=1 jar | cooked=330
oats 50, milk_whole 150, dahi 50, chia 10, honey 10, banana 60
> Stir oats, milk, yogurt, chia and honey together, leave overnight in the fridge and top with banana.

@ avocado_toast | Avocado toast | ایووکاڈو ٹوسٹ | breakfast | dish | serves=1 | serving=2 slices | cooked=128
bread_multigrain 52, avocado 70, lemon_juice 5, salt 1, black_pepper 0.5
> Mash avocado with lemon, salt and pepper and spread it on two slices of toasted multigrain bread.
"""
