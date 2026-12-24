"""Planner attributes for each recipe: allergens, diet, meal slots, role, time.

Allergens and diet come from the ingredient list. A recipe with no ingredient
list gets None for both, which the planner reads as "unknown" and never as
"safe". When an ingredient name could hide an allergen (ghee, custard,
"flour" with no grain named), it is counted as containing it.

Meal slots, dish role and cooking time come from the dish type and name.
Cooking time is an estimate of active plus simmering time, not including
soaking or marinating, and the app labels it "about".
"""

from __future__ import annotations

import re

# Allergen codes match the app's allergy options (OneQuestionCard), plus mustard.
_NOT_DAIRY = re.compile(r"coconut milk|almond milk|soy(a)? milk|rice milk|oat milk|peanut butter|cocoa butter", re.I)
_NOT_WHEAT = re.compile(
    r"corn ?flour|flour,? (corn|gram|rice|maize|bajra|jowar|ragi|millet|potato|tapioca)|"
    r"(gram|rice|maize|bajra|jowar|ragi|millet|potato|tapioca|singhara|buckwheat|kuttu) flour|besan",
    re.I,
)
ALLERGENS: dict[str, re.Pattern] = {
    "milk": re.compile(
        r"\b(milk|dahi|yog(h)?urt|curd|cream|butter|ghee|cheese|paneer|khoa|khoya|mawa|malai|whey|lassi|"
        r"ice cream|condensed|kheer|rabri|custard|chocolate)\b",
        re.I,
    ),
    "egg": re.compile(r"\b(egg|eggs|anda|mayonnaise|meringue)\b", re.I),
    "fish": re.compile(
        r"\b(fish|tilapia|carp|rohu|pomfret|tuna|salmon|sardines?|mackerel|surmai|hilsa|palla|machli|machhli|"
        r"anchov(y|ies)|cod|basa|seer)\b",
        re.I,
    ),
    "shellfish": re.compile(r"\b(prawns?|shrimps?|jhinga|crabs?|lobsters?|squid|mussels?|oysters?|clams?)\b", re.I),
    "peanut": re.compile(r"\b(peanuts?|groundnuts?|ground nuts?|mungfali|moongphali|moongfali|arachis)\b", re.I),
    "tree_nut": re.compile(
        r"\b(almonds?|badam|cashews?|kaju|pistachios?|pista|walnuts?|akhrot|hazelnuts?|pecans?|chilgoza|"
        r"pine nuts?|macadamia|brazil nuts?|nuts|mixed nuts|marzipan|praline)\b",
        re.I,
    ),
    "wheat": re.compile(
        r"\b(wheat|atta|maida|suji|sooji|semolina|daliya|dalia|bread|breads|breadcrumbs?|bun|buns|pita|naan|"
        r"roti|vermicelli|sewai|seviyan|semiya|barley|rye|oats?|oatmeal|noodles?|pasta|macaroni|spaghetti|"
        r"rusks?|biscuits?|cake|soy sauce|flour|puff pastry|pastry|cookies?|wafers?)\b",
        re.I,
    ),
    "soy": re.compile(r"\b(soy|soya|soybeans?|tofu|nutrela|edamame)\b", re.I),
    "sesame": re.compile(r"\b(sesame|til|tahini|gingelly)\b", re.I),
    "mustard": re.compile(r"\b(mustard|sarson|rai)\b", re.I),
}

MEAT = re.compile(
    r"\b(chicken|mutton|beef|lamb|goat|veal|keema|qeema|mince|liver|kidneys?|brain|trotters?|tripe|offal|"
    r"meat|gelatin|gelatine|fish|tilapia|carp|rohu|pomfret|tuna|salmon|sardines?|prawns?|shrimps?|crabs?|"
    r"anchov(y|ies)|turkey|duck|quail|stock cube|bone broth)\b",
    re.I,
)
EGG = re.compile(r"\b(egg|eggs|anda|mayonnaise|meringue)\b", re.I)


def _text(ingredients: list[str]) -> str:
    return " | ".join(i.replace("_", " ") for i in ingredients)


def allergens(ingredients: list[str]) -> list[str] | None:
    """Allergen codes found, [] when none, None when ingredients are unknown."""
    if not ingredients:
        return None
    text = _text(ingredients)
    dairy_text = _NOT_DAIRY.sub(" ", text)
    wheat_text = _NOT_WHEAT.sub(" ", text)
    found = []
    for code, pat in ALLERGENS.items():
        hay = dairy_text if code == "milk" else wheat_text if code == "wheat" else text
        if pat.search(hay):
            found.append(code)
    if re.search(r"peanut butter", text, re.I) and "peanut" not in found:
        found.append("peanut")
    return sorted(found)


def diet(ingredients: list[str]) -> str | None:
    if not ingredients:
        return None
    text = _text(ingredients)
    if MEAT.search(text):
        return "non_veg"
    if EGG.search(text):
        return "eggetarian"
    return "vegetarian"


# ---------------------------------------------------------------- slots and roles
STUFFED_BREAD = re.compile(r"aloo|potato|keema|qeema|anda|egg|paneer|dal|mooli|radish|gobhi|cauliflower|methi|pea|besan|chapshuro", re.I)
BREAKFAST = re.compile(
    r"omelet|omelette|bhurji|halwa puri|porridge|daliya|dalia|upma|poha|oats|oatmeal|cornflakes|muesli|"
    r"french toast|toast|sandwich|idli|dosa|uttapam|cheela|chilla|nihari|paye|anda|egg",
    re.I,
)
COMPLETE = re.compile(
    r"biryani|pulao|pulav|tahari|khichdi|khichri|khitchdi|mandi|chawal|fried rice|rice with|shawarma|roll|"
    r"bun kabab|burger|halwa puri|wrap|pizza|pasta|noodle|macaroni|spaghetti",
    re.I,
)
SIDE = re.compile(r"salad|raita|soup|shorba|kachumber|rasam", re.I)
BAKED_SAVOURY = re.compile(r"straws|crackers?|cookies?|biscuits?|\bpies?\b|tarts?|puffs?|scones?|muffins?|canap|vol-au|quiche|souffle|patties|chowmein", re.I)
DRINK_NAME = re.compile(
    r"shake|smoothie|cocoa|\bnog\b|infused water|sharbat|sherbet|juice|lassi|\btea\b|coffee|\bchai\b|"
    r"lemonade|squash\b|punch\b|cooler\b|kahwa|kehwa|thandai",
    re.I,
)
DESSERT_NAME = re.compile(
    r"mousse|eclairs?|charlotte|trifle|gateau|tukr|jelly|sundae|meringue|"
    r"(lemon|orange|vanilla|chocolate|pineapple|coffee|mango|strawberry|apple|caramel) souffle",
    re.I,
)
PLAIN_STAPLE = re.compile(r"^(plain boiled rice|boiled rice|plain rice)", re.I)


def slots_and_role(name: str, category: str, kind: str) -> tuple[list[str], str]:
    """(meal slots, role). Roles: main (eaten with a staple), complete (a full
    plate on its own), staple (bread or plain rice), side, snack, sweet, drink."""
    if kind == "beverage" or DRINK_NAME.search(name):
        return ["breakfast", "snack"], "drink"
    if kind == "sweet" or DESSERT_NAME.search(name):
        return ["snack"], "sweet"
    if BAKED_SAVOURY.search(name):
        return ["snack"], "snack"
    if kind == "bread":
        if STUFFED_BREAD.search(name):
            return ["breakfast"], "complete"
        if re.search(r"puri|poori|paratha|parantha|bhatura", name, re.I):
            return ["breakfast"], "staple"  # fried breads are a breakfast food
        return ["breakfast", "lunch", "dinner"], "staple"
    if PLAIN_STAPLE.search(name):
        return ["lunch", "dinner"], "staple"
    if SIDE.search(name) or category == "soups":
        return ["lunch", "dinner", "snack"], "side"
    if kind == "snack" or category == "snacks":
        if re.search(r"sandwich", name, re.I):
            return ["breakfast", "snack"], "snack"
        return ["snack"], "snack"
    if COMPLETE.search(name) or category == "rice":
        slots = ["breakfast"] if re.search(r"halwa puri", name, re.I) else ["lunch", "dinner"]
        return slots, "complete"
    if re.search(r"curry|anday|salan|masala|gosht", name, re.I) and category != "breakfast":
        return ["lunch", "dinner"], "main"
    if BREAKFAST.search(name) or category == "breakfast":
        if re.search(r"nihari|paye", name, re.I):
            return ["breakfast", "lunch", "dinner"], "main"
        if re.search(r"porridge|daliya|dalia|upma|poha|oats|oatmeal|cornflakes|muesli|idli|dosa|uttapam|cheela|chilla|sandwich|toast", name, re.I):
            return ["breakfast"], "complete"
        return ["breakfast"], "main"
    return ["lunch", "dinner"], "main"


def cook_minutes(name: str, category: str, kind: str, method: str = "") -> int:
    """About how long it takes, active plus simmering (an estimate)."""
    m = re.search(r"(\d+)(?:\s*-\s*(\d+))?\s*hours?", method)
    if m:
        hours = float(m.group(2) or m.group(1))
        return int(hours * 60 + 30)
    n = name.lower()
    if re.search(r"nihari|paye|haleem|dampukht|sajji|raan", n):
        return 240
    if kind == "beverage":
        return 5
    if re.search(r"salad|raita|kachumber|fruit chaat", n):
        return 10
    if re.search(r"omelet|omelette|bhurji|boiled egg|toast|sandwich|porridge|daliya|oats|upma|poha", n):
        return 15
    if kind == "bread":
        return 30 if STUFFED_BREAD.search(n) else 20
    if kind == "sweet":
        return 60
    if re.search(r"plain boiled rice|plain rice|boiled rice", n):
        return 25
    if re.search(r"biryani|pulao|pulav|tahari|mandi|korma|rogan josh", n):
        return 120 if re.search(r"beef|mutton|lamb|gosht", n) else 75
    if re.search(r"beef|mutton|lamb|gosht|qeema|keema|paye|offal|katakat|maghaz", n):
        return 90 if re.search(r"qeema|keema|mince|katakat|maghaz", n) else 120
    if re.search(r"chicken|murgh|fish|machli|prawn|tikka|kabab|kebab|boti|shawarma|broast|chargha", n):
        return 45
    if re.search(r"daal|dal|chana|chanay|cholay|rajma|lobia|mash|masoor|moong|lentil", n):
        return 60
    if kind == "snack":
        return 30
    return 35


# ---------------------------------------------------------------- cuisine
SOUTH_INDIAN = re.compile(
    r"sambar|sambhar|rasam|dosa|idli|uttapam|appam|upma|\bpoha\b|avial|aviyal|thoran|kootu|pongal|vada|payasam|"
    r"puttu|kozhukattai|charu|pulusu|kura\b|perugu|bisi bele|thokku|kuzhambu|molagootal|olan|erissery|"
    r"pachadi|chutney podi|adai|paniyaram|kesari|mysore|chettinad|kerala|udupi|andhra|tamil",
    re.I,
)
DESI = re.compile(
    r"curry|\bdal\b|daal|dhal|sabzi|subzi|aloo|gobhi|gobi|paneer|masala|pulao|pulav|biryani|khichdi|khichri|"
    r"paratha|parantha|roti|chapati|naan|kulcha|puri|poori|raita|bhaji|bhajji|pakora|pakoda|samosa|chana|"
    r"chole|cholay|rajma|rajmah|keema|qeema|kofta|korma|tikka|kabab|kebab|halwa|kheer|ladoo|laddu|barfi|"
    r"burfi|jalebi|gulab|lassi|chaat|tikki|kachori|saag|palak|methi|bhindi|baingan|karela|lauki|tinda|"
    r"kaddu|arbi|arvi|shalgam|mooli|matar|moong|masoor|mash|urad|lobia|besan|kadhi|dahi|haleem|nihari|"
    r"paya|paye|karahi|kadai|handi|bhuna|do pyaza|dopiaza|jalfrezi|tandoori|seekh|shami|chapli|murgh|"
    r"machli|jhinga|gosht|anda|bhurji|channa|yakhni|yakhani|roghan|rogan|piaza|piyaza|bharwa|butter chicken|chilli chicken|josh|pasanda|kaleji|zarda|sheer|seviyan|sewai|firni|phirni|rabri|kulfi|falooda|"
    r"\b(ka|ki|ke)\b",
    re.I,
)


def cuisine(name: str, source: str) -> str:
    """pk (Health Garden Pakistani recipes), south_asian, south_indian or other."""
    if source == "hg":
        return "pk"
    if SOUTH_INDIAN.search(name):
        return "south_indian"
    if DESI.search(name):
        return "south_asian"
    return "other"
