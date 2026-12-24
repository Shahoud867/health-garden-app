"""Exercise library and safety rules -> supabase/migrations/0023_exercises_compendium.sql.

Run from data/pipeline:  python exercises.py
The migration is GENERATED; edit this file, not the SQL.

Every MET value and activity code is from the 2024 Adult Compendium of
Physical Activities (Herrmann SD et al., J Sport Health Sci 2024;
https://pacompendium.com/), read from its category pages on 2026-12-23.
Where the Compendium has no entry for a specific move, the nearest entry is
used and the row's note says "Nearest entry".

Safety rules (RULES below) turn each exercise's attributes into the list of
conditions and pains it is excluded for. They are conservative, cite their
source, and are marked for clinician review (MANUAL_STEPS ★M-safety). They
never replace a doctor's or physiotherapist's advice, and the app says so.
"""

from __future__ import annotations

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
TARGET = HERE.parents[1] / "supabase" / "migrations" / "0023_exercises_compendium.sql"
SOURCE = "Adult Compendium of Physical Activities (Herrmann et al., 2024)"

# ------------------------------------------------------------------ vocabulary
KINDS = {"strength", "cardio", "mobility", "balance", "sport", "household"}
MUSCLES = {"legs", "glutes", "core", "chest", "back", "shoulders", "arms", "full_body"}
TIERS = ("none", "home_basic", "gym")  # matches users.equipment_access
PLACES = {"home", "small_space", "outdoor", "gym", "pool"}
LEVELS = ("beginner", "intermediate", "advanced")
BODY = {"knee", "back", "neck", "shoulder", "hip", "ankle", "wrist", "elbow", "foot"}
IMPACT = ("none", "low", "high")
POSITIONS = {"standing", "seated", "supine", "prone", "floor", "moving", "water"}
RISKS = {
    "deep_knee",  # deep or loaded knee bending
    "spinal_load",  # loaded bending, twisting or heavy lifting through the back
    "overhead",  # arms working overhead
    "arm_bearing",  # body weight on the hands or arms
    "neck_load",  # pulls on or loads the neck
    "contact",  # contact with others or with a hitting target
    "fall_risk",  # balance challenge or chance of a fall
    "valsalva",  # heavy lifting that invites breath-holding
    "jumping",  # both feet leave the ground
}

# ------------------------------------------------------------------ safety rules
# Each rule: (applies to, test on the exercise, source). "applies to" is a
# condition code from users.conditions, "pregnant" (users.pregnancy_status),
# "older" (age 65+), or "pain_<part>" (user_pains / "this hurts").
RULES = [
    ("knee_pain", lambda e: e["impact"] == "high" or "deep_knee" in e["risks"] or "jumping" in e["risks"],
     "NICE NG226 Osteoarthritis (2022): exercise is core treatment; high-impact and deep loaded knee bending are "
     "left out until a physiotherapist advises otherwise."),
    ("back_pain", lambda e: "spinal_load" in e["risks"] or "jumping" in e["risks"] or "contact" in e["risks"],
     "NICE NG59 Low back pain and sciatica (2016, updated 2020): stay active with guided exercise; loaded bending, "
     "twisting and impact are left out."),
    ("pregnant", lambda e: e["position"] in ("supine", "prone") or bool({"contact", "fall_risk", "valsalva", "jumping"} & set(e["risks"]))
     or e["met"] >= 9,
     "ACOG Committee Opinion 804, Physical Activity and Exercise During Pregnancy and the Postpartum Period (2020): "
     "avoid lying flat on the back, contact sports, activities with a high risk of falling, and very heavy lifting."),
    ("pregnancy", lambda e: e["position"] in ("supine", "prone") or bool({"contact", "fall_risk", "valsalva", "jumping"} & set(e["risks"]))
     or e["met"] >= 9,
     "ACOG Committee Opinion 804 (2020); applied to the 'pregnant or nursing' condition because it does not say which."),
    ("asthma", lambda e: e["met"] >= 9,
     "GINA Global Strategy for Asthma (2024): regular activity is encouraged; very vigorous sustained effort is left "
     "out of automatic plans, warm-up is always included and the reliever inhaler should be at hand."),
    ("hypertension", lambda e: "valsalva" in e["risks"] or e["met"] >= 9,
     "ACSM's Guidelines for Exercise Testing and Prescription, 11th ed. (2021), and Pescatello et al., Med Sci Sports "
     "Exerc 2004: moderate aerobic and resistance work, no maximal lifting or breath-holding."),
    ("heart_disease", lambda e: e["met"] > 4.0 or bool({"valsalva", "contact"} & set(e["risks"])),
     "AHA scientific statement on cardiac rehabilitation (Balady et al., Circulation 2007) and ESC 2020 sports "
     "cardiology guideline: start light to moderate, after clearance from the user's doctor."),
    ("older", lambda e: e["impact"] == "high" or "fall_risk" in e["risks"] or "jumping" in e["risks"],
     "WHO Guidelines on Physical Activity and Sedentary Behaviour (2020): older adults do balance and strength work "
     "at a safe level; high-impact and fall-risk moves are left out of automatic plans."),
] + [
    (f"pain_{part}", (lambda p: lambda e: p in e["loads"])(part),
     "User reported pain here (\"this hurts\"): any exercise that loads this part is swapped out until the pain is "
     "removed from the profile.")
    for part in sorted(BODY)
]  # fmt: skip


# ------------------------------------------------------------------ the library
# key | name | urdu | category | met | code | note | kind | muscles | tier | place | level | loads | impact
#     | position | risks | dose | easier | harder | cue
# dose: "3x12" (sets x reps), "3x30s" (sets x seconds), "20m" (minutes).
DATA = r"""
squats_bodyweight|Squats (bodyweight)|اسکواٹ|Legs|3.8|02022|Calisthenics, moderate effort.|strength|legs,glutes|none|home,small_space,gym|beginner|knee,hip|low|standing|deep_knee|3x12|chair_squat|goblet_squat|Feet hip-width, sit back as if into a chair, knees over toes, stand up tall.
pushups|Push-ups (standard)|پش اپ|Upper Body|3.8|02022|Calisthenics, moderate effort.|strength|chest,arms,shoulders,core|none|home,small_space,gym|intermediate|shoulder,wrist,elbow|low|floor|arm_bearing|3x10|knee_pushups||Hands under shoulders, body in one straight line, lower chest towards the floor and push back up.
lunges|Lunges (walking)|لنجز|Legs|3.8|02022|Calisthenics, moderate effort.|strength|legs,glutes|none|home,gym|intermediate|knee,hip,ankle|low|standing|deep_knee,fall_risk|3x10|reverse_lunges||Step forward, lower until both knees are bent, push through the front heel to step through.
plank|Plank hold (static)|پلینک|Core|2.8|02024|Calisthenics, light effort (the entry names plank).|strength|core,shoulders|none|home,small_space,gym|beginner|shoulder,back,wrist|none|prone|arm_bearing|3x30s|wall_pushups|side_plank|Forearms under shoulders, body straight from head to heels, breathe steadily.
jumping_jacks|Jumping jacks|جمپنگ جیکس|Cardio|7.5|02020|Calisthenics, vigorous effort (the entry names jumping jacks).|cardio|full_body|none|home,small_space|intermediate|knee,ankle,foot|high|standing|jumping,overhead|3x30s|marching_in_place|burpees|Jump feet apart while raising arms overhead, jump back together. Land softly.
walking_2_5mph|Walking, slow (2.5 mph)|آہستہ چلنا|Cardio|3.0|17170||cardio|legs|none|home,outdoor|beginner||low|moving||20m||walking_3mph|Walk at an easy pace you could keep up while chatting.
walking_3mph|Walking, 3 mph|چلنا|Cardio|3.8|17190|Walking 2.8 to 3.4 mph, level, firm surface.|cardio|legs|none|home,outdoor|beginner||low|moving||25m|walking_2_5mph|walking_brisk_3_5mph|Walk at a steady pace, arms swinging naturally.
walking_brisk_3_5mph|Walking, brisk (3.5 mph)|تیز چلنا|Cardio|4.8|17200|Walking 3.5 to 3.9 mph, level, firm surface.|cardio|legs|none|home,outdoor|beginner||low|moving||30m|walking_3mph|walking_4_5mph|Walk briskly: you can talk but not sing.
walking_4_5mph|Walking, 4.5 mph|چلنا (بہت تیز)|Cardio|7.0|17230|Walking 4.5 to 4.9 mph, level, firm surface, very brisk.|cardio|legs|none|outdoor|intermediate||low|moving||30m|walking_brisk_3_5mph|jogging|Walk as fast as you can without breaking into a run.
hill_walking|Walking uphill (gentle slope)|چڑھائی پر چلنا|Cardio|5.3|17034|Climbing hills, no load, 1 to 5% grade, moderate-to-brisk pace.|cardio|legs,glutes|none|outdoor|intermediate|knee|low|moving||30m|walking_brisk_3_5mph|hiking|Shorter steps on the slope, lean slightly forward from the ankles.
stairs_slow|Stair climbing (slow)|سیڑھیاں چڑھنا|Cardio|4.5|17133||cardio|legs,glutes|none|home|beginner|knee|low|moving|deep_knee|10m|walking_3mph|stairs_fast|Climb one step at a time, hold the rail, walk down slowly.
jogging|Jogging|جاگنگ|Cardio|7.5|12020|Jogging, general, self-selected pace.|cardio|legs|none|outdoor|intermediate|knee,ankle,foot|high|moving|jumping|20m|walking_4_5mph|running_6mph|Run gently, land under your hips, keep a pace you can breathe through.
running_6mph|Running, 6 mph|دوڑنا|Cardio|9.3|12050|Running 6 to 6.3 mph (10 min per mile).|cardio|legs|none|outdoor|advanced|knee,ankle,foot,hip|high|moving|jumping|20m|jogging||Steady run, relaxed shoulders, light quick steps.
rope_skipping|Rope skipping (moderate)|رسی کودنا|Cardio|11.8|15551|100 to 120 skips per minute.|cardio|legs,full_body|home_basic|home,outdoor|advanced|knee,ankle,foot|high|standing|jumping|5x1m|rope_skipping_slow||Small jumps on the balls of the feet, turn the rope with the wrists.
wall_sit|Wall sit|وال سٹ|Legs|3.0|02056|Nearest entry: body weight resistance exercises, general. The Compendium has no wall-sit or isometric entry.|strength|legs|none|home,small_space|intermediate|knee|none|standing|deep_knee|3x30s|chair_squat||Back flat on the wall, slide down until knees are bent, hold and breathe.
glute_bridges|Glute bridges|گلوٹ برج|Legs|3.5|02030|Calisthenics, light or moderate effort, general, going up and down from the floor.|strength|glutes,legs,core|none|home,small_space,gym|beginner|hip|none|supine||3x12|||Lie on your back, knees bent, lift your hips until your body is straight from knees to shoulders, lower slowly.
bicycle_crunches|Bicycle crunches|سائیکل کرنچ|Core|2.8|02024|Calisthenics, light effort (the entry names abdominal crunches).|strength|core|none|home,small_space|intermediate|back,neck|none|supine|spinal_load,neck_load|3x12|dead_bug||Lie on your back, bring opposite elbow and knee together while the other leg stretches out. Do not pull the neck.
leg_raises|Leg raises|لیگ ریزز|Core|2.8|02024|Nearest entry: calisthenics, light effort. The Compendium has no leg-raise entry.|strength|core|none|home,small_space|intermediate|back|none|supine|spinal_load|3x10|dead_bug||Lie flat, press the lower back down, lift both legs slowly and lower without arching.
tricep_dips|Tricep dips|ٹرائیسیپ ڈپس|Upper Body|3.0|02056|Nearest entry: body weight resistance exercises, general. The Compendium has no dip entry.|strength|arms,shoulders|none|home,small_space|intermediate|shoulder,wrist,elbow|none|seated|arm_bearing|3x10|wall_pushups||Hands on a sturdy chair edge, bend the elbows to lower, press back up. Keep shoulders down.
high_knees|High knees (running in place)|ہائی نیز|Cardio|4.8|12025|Nearest entry: jogging in place.|cardio|legs,core|none|home,small_space|intermediate|knee,ankle,foot|high|standing|jumping|4x30s|marching_in_place|mountain_climbers|Run on the spot lifting the knees to hip height, land softly.
yoga_hatha|Yoga (Hatha)|یوگا|Flexibility|2.3|02150||mobility|full_body|none|home,small_space|beginner||none|floor||20m|stretching|yoga_surya_namaskar|Slow poses held with steady breathing; never push into pain.
stretching|Stretching (light)|سٹریچنگ|Flexibility|2.3|02101|Stretching, mild.|mobility|full_body|none|home,small_space,gym|beginner||none|standing||10m|||Hold each stretch 20 to 30 seconds without bouncing.
pilates|Pilates|پلیٹس|Core|2.8|02105|Pilates, general.|strength|core|none|home,small_space|beginner|back|none|floor||20m|pilates_mat||Slow controlled moves, breathe out on effort, keep the lower back supported.
swimming_leisure|Swimming (leisure)|تیراکی|Cardio|6.0|18310|Swimming, leisurely, not lap swimming.|cardio|full_body|gym|pool|beginner|shoulder|none|water|overhead|30m|water_walking|swimming_laps_slow|Swim at an easy pace; rest at the wall whenever you need.
cycling_stationary_light|Cycling stationary (light)|سائیکل (ہلکی)|Cardio|4.0|01214|Bicycling, stationary, 50 watts, light effort.|cardio|legs|gym|gym|beginner||none|seated||20m||cycling_stationary_moderate|Seat at hip height, light resistance, steady pedalling.
cycling_stationary_moderate|Cycling stationary (moderate)|سائیکل (درمیانی)|Cardio|5.0|01216|Bicycling, stationary, 60 watts, light to moderate effort.|cardio|legs|gym|gym|beginner||none|seated||25m|cycling_stationary_light||Moderate resistance; you can talk in short sentences.
dancing|Dancing (recreational)|ڈانسنگ|Cardio|6.0|03042|Ballroom dance, recreational.|cardio|full_body|none|home|beginner|knee,ankle|low|standing||20m|cultural_dance||Move to music at a pace that warms you up.
dumbbell_curl|Dumbbell exercises (light)|ڈمبل ورزش|Equipment|3.5|02054|Resistance training, multiple exercises, 8 to 15 reps at varied resistance. Needs dumbbells.|strength|arms,shoulders|home_basic|home,small_space,gym|beginner|elbow,wrist|none|standing||3x12||dumbbell_shoulder_press|Elbows by your sides, curl the weights up and lower slowly.
weight_training_vigorous|Weight training (vigorous)|ویٹ ٹریننگ (سخت)|Gym|6.0|02050|Free weights or machines, power lifting or body building, vigorous effort.|strength|full_body|gym|gym|advanced|back,knee,shoulder|none|standing|valsalva,spinal_load|5x5|weight_training_circuit||Heavy sets with a spotter and coaching only. Breathe out on each lift.
cricket|Cricket (batting, bowling, fielding)|کرکٹ|Sport|4.8|15150||sport|full_body|none|outdoor|beginner|shoulder,back|low|moving|contact|60m|||Warm up first; bowlers start with a short run-up.
badminton|Badminton (social)|بیڈمنٹن|Sport|5.5|15030|Social singles and doubles, general.|sport|full_body|home_basic|outdoor|beginner|shoulder,ankle|low|moving|overhead|40m|||Play rallies at an easy pace before scoring.
football|Football (casual)|فٹ بال|Sport|7.0|15610|Soccer, casual, general.|sport|legs,full_body|none|outdoor|intermediate|knee,ankle|high|moving|contact,jumping|45m|||Warm up with jogging and leg swings first.
mopping|Mopping floors|پوچا لگانا|Household|3.5|05021|Cleaning, mopping, standing, moderate effort.|household|full_body|none|home|beginner|back|none|standing||20m|||Keep the back straight and move the feet, not just the arms.
sweeping|Sweeping (brisk)|جھاڑو لگانا|Household|3.8|05012|Cleaning, sweeping, fast, moderate effort.|household|full_body|none|home|beginner|back|none|standing||20m|||Use a long-handled broom where you can.
cooking|Cooking (moderate effort)|کھانا پکانا|Household|3.5|05049|Cooking or food preparation, moderate effort.|household|full_body|none|home|beginner||none|standing||30m|||
washing_dishes|Washing dishes|برتن دھونا|Household|2.0|05041||household|arms|none|home|beginner||none|standing||15m|||
gardening|Gardening|باغبانی|Household|2.0|08066|Gardening, general.|household|full_body|none|home,outdoor|beginner|back|none|standing||30m|||Bend the knees, not the back, when lifting pots.
wall_pushups|Wall push-ups|دیوار پش اپ|Upper Body|2.8|02024|Nearest entry: calisthenics, light effort.|strength|chest,arms,shoulders|none|home,small_space|beginner|shoulder,wrist|none|standing|arm_bearing|3x12||knee_pushups|Hands on the wall at shoulder height, bend the elbows to bring the chest close, push back.
knee_pushups|Push-ups on the knees|گھٹنوں پر پش اپ|Upper Body|3.8|02022|Calisthenics, moderate effort.|strength|chest,arms,shoulders|none|home,small_space|beginner|shoulder,wrist,elbow|none|floor|arm_bearing|3x10|wall_pushups|pushups|Knees on a folded mat, body straight from knees to head, lower and push up.
incline_pushups|Incline push-ups (on a bed or table edge)|ٹیبل پر پش اپ|Upper Body|3.8|02022|Calisthenics, moderate effort.|strength|chest,arms,shoulders|none|home,small_space|beginner|shoulder,wrist|none|standing|arm_bearing|3x10|wall_pushups|pushups|Hands on a sturdy raised surface, body straight, lower and push back.
chair_squat|Sit-to-stand from a chair|کرسی سے اٹھنا بیٹھنا|Legs|2.8|02340|Sit to stand exercise, 6 to 12 times per minute.|strength|legs,glutes|none|home,small_space|beginner|knee|none|seated||3x10||squats_bodyweight|Sit tall on a firm chair, stand up without using your hands if you can, sit down slowly.
sit_to_stand_fast|Sit-to-stand (faster pace)|کرسی سے تیز اٹھنا بیٹھنا|Legs|4.0|02344|Sit to stand exercise, 18 to 24 times per minute.|strength|legs,glutes|none|home,small_space|intermediate|knee|none|seated||3x15|chair_squat|squats_bodyweight|Stand up and sit down at a steady quicker pace, controlled on the way down.
step_ups|Step-ups (low step)|سٹیپ اپ|Legs|5.5|02001|Aerobic step with a 4-inch step.|cardio|legs,glutes|none|home|beginner|knee,ankle|low|standing|fall_risk|3x10|marching_in_place|aerobic_step_high|Step up with one foot, bring the other up, step down. Use a low stable step and hold a wall.
calf_raises|Calf raises|ایڑیاں اٹھانا|Legs|2.8|02024|Nearest entry: calisthenics, light effort.|strength|legs|none|home,small_space,gym|beginner|ankle,foot|none|standing||3x15|||Hold a wall, rise onto the toes, lower slowly.
side_leg_raise|Side-lying leg raise|کروٹ لے کر ٹانگ اٹھانا|Legs|2.8|02024|Nearest entry: calisthenics, light effort.|strength|glutes,legs|none|home,small_space|beginner|hip|none|floor||3x12|||Lie on your side, lift the top leg slowly and lower it.
bird_dog|Bird dog|برڈ ڈاگ|Core|3.5|02030|Calisthenics, light or moderate effort, general (back exercises).|strength|core,back|none|home,small_space|beginner|wrist,knee|none|floor|arm_bearing|3x10|||On hands and knees, stretch the opposite arm and leg out, hold, return.
dead_bug|Dead bug|ڈیڈ بگ|Core|2.8|02024|Nearest entry: calisthenics, light effort.|strength|core|none|home,small_space|beginner||none|supine||3x10|||On your back, arms up, knees bent; lower opposite arm and leg slowly, keep the lower back down.
cat_cow|Cat-cow stretch|کیٹ کاؤ|Flexibility|2.3|02101|Nearest entry: stretching, mild.|mobility|back,core|none|home,small_space|beginner|wrist|none|floor|arm_bearing|2x10|||On hands and knees, round the back up, then let it dip gently; move with the breath.
back_extension|Back extension (superman)|سپرمین|Core|3.5|02030|Calisthenics, light or moderate effort, general (back exercises).|strength|back,glutes|none|home,small_space|intermediate|back,neck|none|prone|spinal_load|3x10|bird_dog||Lie face down, lift chest and legs a little, hold two seconds, lower.
side_plank|Side plank|سائیڈ پلینک|Core|2.8|02024|Calisthenics, light effort (the entry names plank).|strength|core|none|home,small_space|intermediate|shoulder|none|floor|arm_bearing|3x20s|plank||On one forearm, hips lifted, body straight; hold, then switch sides.
crunches|Crunches|کرنچز|Core|2.8|02024|Calisthenics, light effort (the entry names abdominal crunches).|strength|core|none|home,small_space|beginner|back,neck|none|supine|spinal_load,neck_load|3x12|dead_bug|bicycle_crunches|Knees bent, hands across the chest, lift the shoulders a little and lower.
mountain_climbers|Mountain climbers|ماؤنٹین کلائمبر|Cardio|7.5|02020|Calisthenics, vigorous effort (mountain climbers, burpees).|cardio|core,legs,shoulders|none|home,small_space|intermediate|shoulder,wrist,knee|high|prone|arm_bearing|4x30s|high_knees|burpees|In a push-up position, drive the knees towards the chest in turn, quickly.
burpees|Burpees|برپیز|Cardio|7.5|02020|Calisthenics, vigorous effort (the entry names burpees).|cardio|full_body|none|home,small_space|advanced|knee,shoulder,wrist,back|high|moving|jumping,arm_bearing|4x8|squat_thrust_slow||Squat, hands down, step or jump back to a plank, return and stand or jump.
squat_thrust_slow|Burpee without the jump (step-back)|سٹیپ بیک برپی|Cardio|3.8|02022|Calisthenics, moderate effort.|cardio|full_body|none|home,small_space|intermediate|knee,shoulder,wrist|low|moving|arm_bearing|3x8||burpees|Squat, hands down, step back one foot at a time to a plank, step in and stand.
squat_jumps|Squat jumps|اسکواٹ جمپ|Cardio|11.0|02214|High intensity interval exercise, burpees, mountain climbers, squat jumps, vigorous.|cardio|legs,glutes|none|home,small_space|advanced|knee,ankle,hip|high|standing|jumping,deep_knee|4x10|squats_bodyweight||Squat, jump up, land softly back into the squat.
reverse_lunges|Reverse lunges|ریورس لنج|Legs|3.8|02022|Calisthenics, moderate effort (the entry names lunges).|strength|legs,glutes|none|home,small_space,gym|beginner|knee,hip|low|standing|deep_knee|3x10|chair_squat|lunges|Step one foot back, lower the back knee towards the floor, push back to standing.
sumo_squat|Wide-stance squat|چوڑا اسکواٹ|Legs|3.8|02022|Calisthenics, moderate effort.|strength|legs,glutes|none|home,small_space,gym|beginner|knee,hip|low|standing|deep_knee|3x12|chair_squat|goblet_squat|Feet wide, toes turned out, sit down between the heels, stand up.
glute_kickback|Glute kickbacks (on hands and knees)|گلوٹ کک بیک|Legs|3.5|02030|Calisthenics, light or moderate effort, general.|strength|glutes|none|home,small_space|beginner|wrist|none|floor|arm_bearing|3x12|||On hands and knees, push one heel up towards the ceiling, lower slowly.
clamshells|Clamshells|کلیم شیل|Legs|2.8|02024|Nearest entry: calisthenics, light effort.|strength|glutes|none|home,small_space|beginner|hip|none|floor||3x15|||Lie on your side, knees bent, open the top knee like a shell, close slowly.
shoulder_taps|Plank shoulder taps|شولڈر ٹیپس|Core|3.8|02022|Calisthenics, moderate effort.|strength|core,shoulders|none|home,small_space|intermediate|shoulder,wrist|none|prone|arm_bearing|3x20|plank||In a high plank, tap each shoulder with the opposite hand, hips still.
good_morning|Bodyweight hip hinge (good morning)|ہپ ہنج|Legs|3.8|02022|Calisthenics, moderate effort.|strength|glutes,legs,back|none|home,small_space|beginner|back,hip|none|standing||3x12|||Hands on hips, push the hips back with a flat back, stand up by squeezing the glutes.
hiit_moderate|Interval workout (moderate)|وقفوں والی ورزش (درمیانی)|Cardio|7.0|02210|High intensity interval exercise, moderate effort.|cardio|full_body|none|home,small_space|intermediate|knee,ankle|high|moving|jumping|20m|circuit_moderate|hiit_vigorous|Short hard bursts (30 s) with easy recovery (60 s).
hiit_vigorous|Interval workout (vigorous, Tabata)|وقفوں والی ورزش (سخت)|Cardio|11.0|02214|High intensity interval exercise, burpees, mountain climbers, squat jumps, Tabata, vigorous.|cardio|full_body|none|home,small_space|advanced|knee,ankle,shoulder|high|moving|jumping,arm_bearing|15m|hiit_moderate||20 s all-out, 10 s rest, eight rounds per block.
circuit_light|Circuit training (light)|سرکٹ ٹریننگ (ہلکی)|Cardio|3.5|02034|Circuit training, light effort.|strength|full_body|none|home,small_space|beginner||low|moving||20m||circuit_moderate|Move through 5 to 6 easy exercises with short rests.
circuit_moderate|Circuit training (moderate)|سرکٹ ٹریننگ (درمیانی)|Cardio|5.0|02035|Circuit training, moderate effort.|strength|full_body|none|home,small_space,gym|intermediate|knee|low|moving||25m|circuit_light|hiit_moderate|Move through 6 to 8 exercises, 40 s each, 20 s rest.
home_cardio_video|Home cardio workout (follow-along)|گھر پر کارڈیو|Cardio|4.0|02143|Video exercise workouts, cardio-resistance, moderate.|cardio|full_body|none|home,small_space|beginner||low|moving||20m|marching_in_place|hiit_moderate|Follow a low-impact routine at a pace that warms you up.
marching_in_place|Marching in place|ایک جگہ مارچ|Cardio|2.8|02024|Nearest entry: calisthenics, light effort.|cardio|legs|none|home,small_space|beginner||low|standing||10m|seated_marching|high_knees|Lift the knees in turn and swing the arms; hold a chair if needed.
jogging_in_place|Jogging in place|ایک جگہ جاگنگ|Cardio|4.8|12025|Jogging in place.|cardio|legs|none|home,small_space|beginner|knee,ankle|high|standing|jumping|10m|marching_in_place|high_knees|Jog gently on the spot on a soft surface.
aerobic_step_low|Step aerobics (4-inch step)|سٹیپ ایروبکس|Cardio|5.5|02001|Aerobic step with a 4-inch step.|cardio|legs|home_basic|home,gym|beginner|knee,ankle|low|standing|fall_risk|20m|marching_in_place|aerobic_step_high|Step up and down in a rhythm, whole foot on the step.
aerobic_step_high|Step aerobics (6 to 8 inch step)|سٹیپ ایروبکس (اونچا)|Cardio|7.3|02002|Aerobic step with a 6 to 8 inch step.|cardio|legs,glutes|home_basic|home,gym|intermediate|knee,ankle|low|standing|fall_risk,deep_knee|20m|aerobic_step_low||Same steps on a higher platform; keep the knee over the foot.
seated_arm_circles|Seated arm exercises|بیٹھ کر بازوؤں کی ورزش|Seated|2.5|02140|Video exercise workouts, light (seated).|strength|arms,shoulders|none|home,small_space|beginner|shoulder|none|seated||3x15|||Sit tall, circle the arms forwards and back, then punch slowly forward.
seated_leg_extension|Seated knee extensions|بیٹھ کر ٹانگ سیدھی کرنا|Seated|2.5|02140|Video exercise workouts, light (seated).|strength|legs|none|home,small_space|beginner||none|seated||3x12||chair_squat|Sit tall, straighten one knee, hold two seconds, lower. Switch legs.
seated_marching|Seated marching|بیٹھ کر مارچ|Seated|2.5|02140|Video exercise workouts, light (seated).|cardio|legs,core|none|home,small_space|beginner||none|seated||10m||marching_in_place|Sit tall and lift the knees in turn with arm swings.
single_leg_stand|Single-leg balance (holding a chair)|ایک ٹانگ پر توازن|Balance|2.5|02140|Nearest entry: video exercise workouts, light. The Compendium has no balance-training entry.|balance|legs,core|none|home,small_space|beginner|ankle|none|standing|fall_risk|3x20s||heel_to_toe_walk|Hold a chair back, lift one foot and balance; switch.
heel_to_toe_walk|Heel-to-toe walk|ایڑی سے انگوٹھے تک چلنا|Balance|3.0|17170|Nearest entry: walking, slow.|balance|legs,core|none|home,small_space|beginner||none|moving|fall_risk|3x10||single_leg_stand|Walk in a straight line placing the heel right in front of the toes, near a wall.
yoga_surya_namaskar|Sun salutation (Surya namaskar)|سوریہ نمسکار|Flexibility|3.5|02180|Yoga, Surya Namaskar.|mobility|full_body|none|home,small_space|intermediate|wrist,back,shoulder|none|floor|arm_bearing|15m|yoga_hatha|yoga_power|Flow through the sequence with the breath; skip any pose that hurts.
yoga_power|Power yoga|پاور یوگا|Flexibility|4.0|02160|Yoga, Power.|mobility|full_body|none|home,small_space|advanced|wrist,shoulder,back|none|floor|arm_bearing|30m|yoga_vinyasa||Continuous strong poses; rest in child's pose whenever needed.
yoga_vinyasa|Vinyasa yoga|ونیاسا یوگا|Flexibility|2.7|02185|Yoga, Vinyasa.|mobility|full_body|none|home,small_space|intermediate|wrist,shoulder|none|floor|arm_bearing|25m|yoga_hatha|yoga_power|Linked poses moving with each breath.
pilates_mat|Pilates (mat, traditional)|پلیٹس (میٹ)|Core|1.8|02103|Pilates, traditional, mat.|strength|core|none|home,small_space|beginner||none|floor||20m||pilates|Slow mat moves with controlled breathing.
neck_shoulder_mobility|Neck and shoulder mobility|گردن اور کندھوں کی ورزش|Flexibility|2.3|02101|Nearest entry: stretching, mild.|mobility|shoulders|none|home,small_space|beginner||none|seated||5m|||Slow shoulder rolls, gentle head turns and tilts within a pain-free range.
hamstring_stretch|Hamstring and hip stretch|ٹانگوں کا سٹریچ|Flexibility|2.3|02101|Stretching, mild.|mobility|legs|none|home,small_space|beginner||none|seated||5m|||Sit on a chair edge, one leg straight, lean forward from the hips until a gentle stretch.
dumbbell_shoulder_press|Dumbbell shoulder press|ڈمبل شولڈر پریس|Equipment|3.5|02054|Resistance training, multiple exercises, 8 to 15 reps.|strength|shoulders,arms|home_basic|home,small_space,gym|intermediate|shoulder,neck|none|seated|overhead,neck_load|3x10|dumbbell_curl||Sit tall, press the weights overhead without arching the back, lower to shoulder height.
dumbbell_row|One-arm dumbbell row|ڈمبل رو|Equipment|3.5|02054|Resistance training, multiple exercises, 8 to 15 reps.|strength|back,arms|home_basic|home,small_space,gym|beginner|back|none|standing||3x10|||One hand on a chair, flat back, pull the weight to the hip, lower slowly.
goblet_squat|Goblet squat|گوبلٹ اسکواٹ|Equipment|5.0|02052|Resistance training, squats, slow or explosive effort.|strength|legs,glutes|home_basic|home,gym|intermediate|knee,hip,back|none|standing|deep_knee|3x10|squats_bodyweight||Hold one weight at the chest, squat between the knees, stand tall.
dumbbell_deadlift|Romanian deadlift (dumbbells)|ڈمبل ڈیڈ لفٹ|Equipment|5.0|02052|Resistance training, squats, deadlift, slow or explosive effort.|strength|glutes,legs,back|home_basic|home,gym|intermediate|back,hip|none|standing|spinal_load|3x10|good_morning||Soft knees, push the hips back with a flat back, lower the weights along the legs, stand up.
band_row|Resistance band row|بینڈ رو|Equipment|3.5|02054|Nearest entry: resistance training, multiple exercises. The Compendium has no band entry.|strength|back,arms|home_basic|home,small_space|beginner||none|seated||3x12|||Band around the feet, sit tall, pull the hands to the ribs, squeeze the shoulder blades.
kettlebell_swings|Kettlebell swings|کیٹل بیل سوئنگ|Equipment|9.8|02058|Kettlebell swings.|strength|glutes,legs,back,full_body|home_basic|home,gym|advanced|back,hip|none|standing|spinal_load|5x15|dumbbell_deadlift||Hinge at the hips and snap them forward to swing the bell to chest height. Learn with a coach.
barbell_deadlift|Barbell deadlift|باربل ڈیڈ لفٹ|Gym|5.0|02052|Resistance training, squats, deadlift, slow or explosive effort.|strength|full_body|gym|gym|intermediate|back,hip,knee|none|standing|spinal_load,valsalva|4x6|dumbbell_deadlift||Bar over mid-foot, flat back, push the floor away to stand. Learn with a trainer.
bench_press|Bench press|بینچ پریس|Gym|3.5|02054|Resistance training, multiple exercises, 8 to 15 reps.|strength|chest,arms,shoulders|gym|gym|intermediate|shoulder,elbow,wrist|none|supine||3x10|incline_pushups||Feet flat, lower the bar to the chest with control, press up. Use a spotter.
lat_pulldown|Lat pulldown|لیٹ پل ڈاؤن|Gym|3.5|02054|Resistance training, multiple exercises, 8 to 15 reps.|strength|back,arms|gym|gym|beginner|shoulder|none|seated|overhead|3x12|band_row||Pull the bar to the upper chest, elbows down and back, return slowly.
leg_press|Leg press machine|لیگ پریس|Gym|3.5|02054|Resistance training, multiple exercises, 8 to 15 reps.|strength|legs,glutes|gym|gym|beginner|knee,hip|none|seated|deep_knee|3x12|chair_squat||Feet flat on the plate, lower until knees are bent at about 90 degrees, press without locking.
weight_training_circuit|Machine circuit (moderate)|مشین سرکٹ|Gym|5.0|02061|Health club exercise classes, general, gym or weight training combined.|strength|full_body|gym|gym|beginner||none|seated||40m||weight_training_vigorous|Go round the machines with light-to-moderate weights, 12 to 15 reps each.
elliptical_moderate|Elliptical trainer|ایلپٹیکل مشین|Gym|5.0|02048|Elliptical trainer, moderate effort.|cardio|full_body|gym|gym|beginner||none|standing||25m|treadmill_walk||Smooth strides, upright posture, moderate resistance.
rowing_machine|Rowing machine (moderate)|روئنگ مشین|Gym|5.0|02071|Rowing, stationary ergometer, general, under 100 watts, moderate effort.|cardio|full_body,back|gym|gym|intermediate|back|none|seated|spinal_load|20m|cycling_stationary_light||Push with the legs first, then lean back slightly and pull the handle to the ribs.
stair_climber|Stair climber machine|سٹیئر مشین|Gym|9.3|02065|Stair treadmill ergometer, general.|cardio|legs,glutes|gym|gym|advanced|knee|low|standing|deep_knee|20m|treadmill_walk||Light hold on the rails, full steps, upright body.
treadmill_walk|Treadmill walking (3 to 3.4 mph)|ٹریڈ مل پر چلنا|Gym|3.8|17355|Walking, treadmill, 3.0 to 3.4 mph, 0% grade.|cardio|legs|gym|gym|beginner||low|moving||30m||elliptical_moderate|Walk without holding the rails if you can; clip the safety key on.
stairs_fast|Stair climbing (fast)|تیزی سے سیڑھیاں چڑھنا|Cardio|9.3|17134|Stair climbing, fast pace, one step at a time.|cardio|legs,glutes|none|home|advanced|knee|low|moving|deep_knee,fall_risk|10m|stairs_slow||Quick steps, one at a time, hand near the rail.
stairs_down|Walking down stairs|سیڑھیاں اترنا|Cardio|3.5|17070|Descending stairs.|cardio|legs|none|home|beginner|knee|low|moving|fall_risk|10m|||Slowly, one step at a time, holding the rail.
hiking|Hiking (cross-country)|پہاڑی سیر|Cardio|6.0|17080|Hiking, cross country.|cardio|legs,glutes|none|outdoor|intermediate|knee,ankle|low|moving|fall_risk|60m|hill_walking||Wear good shoes, carry water, go with someone.
nordic_walking|Pole walking (Nordic)|چھڑی کے ساتھ تیز چلنا|Cardio|4.3|17302|Walking for exercise, 2.5 to 3.5 mph, with ski poles (Nordic walking), level, moderate.|cardio|full_body|home_basic|outdoor|beginner||low|moving||30m|walking_3mph||Plant the poles behind you and push as you walk.
walking_with_children|Walking with children or a pram|بچوں کے ساتھ سیر|Cardio|3.8|17100|Pushing or pulling stroller with child, or walking with children, 2.5 to 3.1 mph.|cardio|legs|none|outdoor|beginner||low|moving||30m|||A steady family walk counts.
running_5mph|Running, 5 mph|دوڑنا (5 میل)|Cardio|8.5|12030|Running, 5.0 to 5.2 mph (12 min per mile).|cardio|legs|none|outdoor|intermediate|knee,ankle,foot|high|moving|jumping|20m|jogging|running_6mph|Comfortable run; walk breaks are fine.
cycling_leisure|Cycling outdoors (leisure)|سائیکل چلانا|Cardio|4.0|01010|Bicycling, under 10 mph, leisure.|cardio|legs|home_basic|outdoor|beginner||none|seated|fall_risk|30m||cycling_stationary_moderate|Easy pace on a safe road or park path; wear a helmet.
swimming_laps_slow|Swimming laps (slow freestyle)|تیراکی (لیپس)|Cardio|5.8|18240|Swimming laps, freestyle, slow, recreational.|cardio|full_body|gym|pool|intermediate|shoulder,neck|none|water|overhead|30m|swimming_leisure||Easy front crawl, rest at the wall between lengths.
water_aerobics|Water aerobics|پانی میں ایروبکس|Cardio|5.5|18355|Water aerobics, water calisthenics, general.|cardio|full_body|gym|pool|beginner||none|water||30m|water_walking||Chest-deep water, follow the class moves; the water supports the joints.
water_walking|Walking in water|پانی میں چلنا|Cardio|4.8|18368|Water walking, moderate effort, moderate pace.|cardio|legs|gym|pool|beginner||none|water||20m||water_aerobics|Walk across the shallow end at a steady pace.
table_tennis|Table tennis|ٹیبل ٹینس|Sport|4.0|15660|Table tennis, ping pong.|sport|arms,legs|gym|gym|beginner|shoulder,wrist|low|moving||30m|||Rally at an easy pace to warm up.
volleyball|Volleyball (non-competitive)|والی بال|Sport|3.0|15720|Volleyball, non-competitive, 6 to 9 member team, general.|sport|full_body|none|outdoor|beginner|shoulder,knee,ankle|high|moving|overhead,jumping|45m|||Warm up the shoulders first.
basketball_shooting|Basketball (shooting baskets)|باسکٹ بال|Sport|5.0|15070|Basketball, shooting baskets.|sport|full_body|home_basic|outdoor|beginner|shoulder,knee|low|moving|overhead|30m|||Shoot from different spots, jog to fetch the ball.
tennis_doubles|Tennis (doubles)|ٹینس|Sport|4.5|15685|Tennis, doubles.|sport|full_body|gym|outdoor|intermediate|shoulder,elbow,knee|low|moving|overhead|60m|||Warm up with short rallies.
squash|Squash|اسکواش|Sport|7.3|15652|Squash, general.|sport|full_body|gym|gym|advanced|knee,ankle,shoulder|high|moving|jumping,fall_risk|40m|||Warm up well; wear eye protection.
hockey_field|Field hockey|ہاکی|Sport|7.8|15350|Hockey, field.|sport|full_body|home_basic|outdoor|intermediate|back,knee,ankle|high|moving|contact,fall_risk|60m|||Warm up and wear shin guards.
boxing_bag|Punching bag (boxing)|پنچنگ بیگ|Sport|5.8|15110|Boxing, punching bag.|sport|arms,shoulders,core|gym|gym|intermediate|shoulder,wrist,neck|none|standing|contact|20m|||Wrap your hands, punch in short rounds with rests.
martial_arts|Martial arts (karate, taekwondo, judo)|مارشل آرٹس|Sport|10.3|15430|Martial arts, different types, moderate pace.|sport|full_body|gym|gym|advanced|knee,shoulder,back,neck|high|moving|contact,fall_risk,jumping|60m|||Train with a qualified coach.
rope_skipping_slow|Rope skipping (slow)|رسی کودنا (آہستہ)|Cardio|8.3|15552|Rope jumping, slow pace, under 100 skips per minute, two-foot skip.|cardio|legs|home_basic|home,outdoor|intermediate|knee,ankle,foot|high|standing|jumping|5x1m|jogging_in_place|rope_skipping|Slow two-foot bounce, rest between rounds.
cultural_dance|Cultural dance (bhangra, luddi, attan)|بھنگڑا / لڈی|Cardio|4.5|03025|Ethnic or cultural dancing.|cardio|full_body|none|home|beginner|knee,ankle|low|standing||20m|marching_in_place|dancing|Dance to your favourite songs at home.
zumba_home|Zumba (home video)|زومبا|Cardio|5.5|02315|Zumba, home video.|cardio|full_body|none|home|beginner|knee,ankle|low|standing||25m|home_cardio_video||Follow a beginner routine; low-impact options are fine.
frisbee|Frisbee|فریزبی|Sport|3.0|15240|Frisbee playing, general.|sport|full_body|home_basic|outdoor|beginner|shoulder|low|moving||30m|||Throw and chase at an easy pace.
active_games|Active games with children (pithu garam, tag)|بچوں کے ساتھ کھیل|Sport|5.8|15135|Children's games, adults playing (hopscotch, dodge ball, tag), moderate effort.|sport|full_body|none|outdoor|beginner|knee,ankle|high|moving|fall_risk,jumping|30m|||Play in a safe open space.
"""

DOSE_RE = __import__("re").compile(r"^(?:(\d+)x)?(\d+)(s|m)?$")


def parse() -> list[dict]:
    rows = []
    for line in DATA.strip().splitlines():
        p = line.split("|")
        if len(p) != 20:
            raise ValueError(f"{p[0]}: expected 20 fields, got {len(p)}")
        (key, name, urdu, category, met, code, note, kind, muscles, tier, place, level, loads, impact, position,
         risks, dose, easier, harder, cue) = p  # fmt: skip
        e = {
            "key": key, "name": name, "urdu": urdu, "category": category, "met": float(met), "code": code,
            "note": note, "kind": kind, "muscles": _list(muscles), "tier": tier, "place": _list(place),
            "level": level, "loads": _list(loads), "impact": impact, "position": position, "risks": _list(risks),
            "easier": easier or None, "harder": harder or None, "cue": cue or None,
        }  # fmt: skip
        e.update(_dose(dose, key))
        rows.append(e)
    _validate(rows)
    for e in rows:
        e["excluded_for"] = sorted(who for who, test, _ in RULES if test(e))
        e["intensity"] = "Light" if e["met"] < 3 else "Moderate" if e["met"] < 6 else "Vigorous"
    return rows


def _list(s: str) -> list[str]:
    return [x for x in s.split(",") if x]


def _dose(s: str, key: str) -> dict:
    sets = reps = seconds = minutes = None
    if s.endswith("m") and "x" not in s:
        minutes = int(s[:-1])
        unit = "minutes"
    else:
        sets_s, rest = s.split("x", 1)
        sets = int(sets_s)
        if rest.endswith("s"):
            seconds, unit = int(rest[:-1]), "seconds"
        elif rest.endswith("m"):
            seconds, unit = int(rest[:-1]) * 60, "seconds"
        else:
            reps, unit = int(rest), "reps"
    if unit == "minutes" and not 1 <= minutes <= 120:
        raise ValueError(f"{key}: dose {s}")
    return {"dose_unit": unit, "sets": sets, "reps": reps, "seconds": seconds, "minutes": minutes}


def _validate(rows: list[dict]) -> None:
    keys = {e["key"] for e in rows}
    if len(keys) != len(rows):
        raise ValueError("duplicate exercise key")
    for e in rows:
        k = e["key"]
        assert e["kind"] in KINDS, k
        assert set(e["muscles"]) <= MUSCLES and e["muscles"], k
        assert e["tier"] in TIERS, k
        assert set(e["place"]) <= PLACES and e["place"], k
        assert e["level"] in LEVELS, k
        assert set(e["loads"]) <= BODY, k
        assert e["impact"] in IMPACT, k
        assert e["position"] in POSITIONS, k
        assert set(e["risks"]) <= RISKS, (k, e["risks"])
        assert 1.0 <= e["met"] <= 15.0, k
        assert len(e["code"]) == 5 and e["code"].isdigit(), k
        for other in (e["easier"], e["harder"]):
            assert other is None or other in keys, (k, other)
        assert e["urdu"], k


# ------------------------------------------------------------------ SQL
def q(v) -> str:
    if v is None or v == "":
        return "NULL"
    return "'" + str(v).replace("'", "''") + "'"


def arr(items: list[str]) -> str:
    return "ARRAY[" + ", ".join(q(i) for i in items) + "]::TEXT[]" if items else "'{}'::TEXT[]"


def legacy_exclude(e: dict) -> str:
    """The old comma-separated column, kept for candidate_exercises_for_user."""
    return ",".join(c for c in e["excluded_for"] if not c.startswith("pain_") and c not in ("older", "pregnant"))


COLS = (
    "source_key, exercise_name, urdu_name, category, intensity_level, met_value, exclude_conditions, "
    "duration_assumption_min, compendium_code, source, notes, is_active, kind, muscles, equipment_tier, place, "
    "level, loads, impact, position, risks, excluded_for, dose_unit, default_sets, default_reps, "
    "default_seconds, default_minutes, easier_key, harder_key, cue"
)


def values(e: dict) -> str:
    return "(" + ", ".join([
        q(e["key"]), q(e["name"]), q(e["urdu"]), q(e["category"]), q(e["intensity"]), f"{e['met']:.1f}",
        q(legacy_exclude(e)), "1", q(e["code"]), q(SOURCE), q(e["note"]), "TRUE", q(e["kind"]), arr(e["muscles"]),
        q(e["tier"]), arr(e["place"]), q(e["level"]), arr(e["loads"]), q(e["impact"]), q(e["position"]),
        arr(e["risks"]), arr(e["excluded_for"]), q(e["dose_unit"]), q(e["sets"]), q(e["reps"]), q(e["seconds"]),
        q(e["minutes"]), q(e["easier"]), q(e["harder"]), q(e["cue"]),
    ]) + ")"  # fmt: skip


HEADER = """-- 0023: exercise library (GENERATED by data/pipeline/exercises.py; do not edit by hand).
--
-- Every MET value and activity code is from the 2024 Adult Compendium of
-- Physical Activities (Herrmann et al., 2024; https://pacompendium.com/), read
-- from its category pages on 2026-12-23. compendium_code lets anyone check a
-- value against the source. Where the Compendium has no entry for a specific
-- move, the nearest entry is used and the notes column says so.
--
-- The original seeded rows were labelled "ACSM Compendium" (audit DATA-3); the
-- Compendium is not an ACSM publication and several values did not match it.
--
-- Rows are matched by a stable source_key. workout_logs.exercise_id references
-- exercises(id), so rows are never deleted: existing rows are updated in
-- place and rows not in this list are retired (is_active = FALSE). Logged
-- calories are stored on each log row, so history does not change.
--
-- excluded_for lists the conditions and pains an exercise is left out for.
-- The rules and their sources are in data/pipeline/exercises.py (RULES); they
-- are conservative and flagged for clinician review.
"""

SCHEMA = """
ALTER TABLE exercises
  ADD COLUMN IF NOT EXISTS source_key VARCHAR(64) UNIQUE,
  ADD COLUMN IF NOT EXISTS compendium_code VARCHAR(10),
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS kind VARCHAR(12)
    CHECK (kind IN ('strength', 'cardio', 'mobility', 'balance', 'sport', 'household')),
  ADD COLUMN IF NOT EXISTS muscles TEXT[],
  ADD COLUMN IF NOT EXISTS equipment_tier VARCHAR(12) CHECK (equipment_tier IN ('none', 'home_basic', 'gym')),
  ADD COLUMN IF NOT EXISTS place TEXT[],
  ADD COLUMN IF NOT EXISTS level VARCHAR(12) CHECK (level IN ('beginner', 'intermediate', 'advanced')),
  ADD COLUMN IF NOT EXISTS loads TEXT[],
  ADD COLUMN IF NOT EXISTS impact VARCHAR(4) CHECK (impact IN ('none', 'low', 'high')),
  ADD COLUMN IF NOT EXISTS position VARCHAR(10),
  ADD COLUMN IF NOT EXISTS risks TEXT[],
  ADD COLUMN IF NOT EXISTS excluded_for TEXT[],
  ADD COLUMN IF NOT EXISTS dose_unit VARCHAR(8) CHECK (dose_unit IN ('reps', 'seconds', 'minutes')),
  ADD COLUMN IF NOT EXISTS default_sets SMALLINT CHECK (default_sets BETWEEN 1 AND 10),
  ADD COLUMN IF NOT EXISTS default_reps SMALLINT CHECK (default_reps BETWEEN 1 AND 50),
  ADD COLUMN IF NOT EXISTS default_seconds SMALLINT CHECK (default_seconds BETWEEN 5 AND 600),
  ADD COLUMN IF NOT EXISTS default_minutes SMALLINT CHECK (default_minutes BETWEEN 1 AND 120),
  ADD COLUMN IF NOT EXISTS easier_key VARCHAR(64),
  ADD COLUMN IF NOT EXISTS harder_key VARCHAR(64),
  ADD COLUMN IF NOT EXISTS cue TEXT;

CREATE INDEX IF NOT EXISTS idx_exercises_active ON exercises (is_active);

-- Give the original seeded rows (matched by their old names) a source_key,
-- so the upsert below updates them instead of adding duplicates. Only the
-- lowest id per name is claimed, in case a name was inserted twice.
UPDATE exercises e
SET source_key = m.key
FROM (VALUES
  ('Squats (bodyweight)', 'squats_bodyweight'),
  ('Push-ups (standard)', 'pushups'),
  ('Lunges (walking)', 'lunges'),
  ('Plank hold (static)', 'plank'),
  ('Jumping jacks', 'jumping_jacks'),
  ('Walking, 3 mph', 'walking_3mph'),
  ('Walking, 4.5 mph', 'walking_4_5mph'),
  ('Wall sit', 'wall_sit'),
  ('Glute bridges', 'glute_bridges'),
  ('Bicycle crunches', 'bicycle_crunches'),
  ('Yoga (Hatha)', 'yoga_hatha'),
  ('Stretching (light)', 'stretching'),
  ('Swimming (leisure)', 'swimming_leisure'),
  ('Cycling stationary (light)', 'cycling_stationary_light'),
  ('Dumbbell curl (light)', 'dumbbell_curl'),
  ('Tricep dips', 'tricep_dips'),
  ('High knees', 'high_knees'),
  ('Leg raises', 'leg_raises'),
  ('Dancing (social, moderate)', 'dancing'),
  ('Pilates', 'pilates')
) AS m(old_name, key)
WHERE e.exercise_name = m.old_name
  AND e.source_key IS NULL
  AND e.id = (SELECT min(x.id) FROM exercises x WHERE x.exercise_name = m.old_name)
  AND NOT EXISTS (SELECT 1 FROM exercises y WHERE y.source_key = m.key);
"""

FOOTER = """
-- Plans: offer only active rows, never household chores as a workout, and
-- skip equipment the user does not have. (The plan engine in
-- supabase/functions/_shared/plan/ applies the full excluded_for rules.)
CREATE OR REPLACE FUNCTION candidate_exercises_for_user(p_user_id UUID, p_limit INT DEFAULT 25)
RETURNS TABLE (
  id BIGINT,
  exercise_name VARCHAR,
  urdu_name VARCHAR,
  category VARCHAR,
  met_value DECIMAL,
  intensity_level VARCHAR
) AS $$
DECLARE
  u RECORD;
BEGIN
  -- users.id, not bare id: the RETURNS TABLE column `id` is in scope here.
  SELECT * INTO u FROM users WHERE users.id = p_user_id;

  RETURN QUERY
  SELECT e.id, e.exercise_name, e.urdu_name, e.category, e.met_value, e.intensity_level
  FROM exercises e
  WHERE e.is_active
    AND e.category IS DISTINCT FROM 'Household'
    AND (u.conditions IS NULL OR NOT EXISTS (
       SELECT 1 FROM unnest(string_to_array(u.conditions, ',')) c
       WHERE trim(c) = ANY (e.excluded_for)
    ))
    AND (u.equipment_access = 'gym'
         OR (u.equipment_access = 'home_basic' AND e.equipment_tier IN ('none', 'home_basic'))
         OR e.equipment_tier = 'none')
  ORDER BY random()
  LIMIT p_limit;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE EXECUTE ON FUNCTION candidate_exercises_for_user(UUID, INT) FROM PUBLIC, anon, authenticated;
"""


def main() -> None:
    rows = parse()
    workout = [e for e in rows if e["kind"] != "household"]
    lines = [HEADER, SCHEMA, f"INSERT INTO exercises ({COLS}) VALUES"]
    lines.append(",\n".join(values(e) for e in rows))
    updates = ",\n  ".join(f"{c.strip()} = EXCLUDED.{c.strip()}" for c in COLS.split(",") if c.strip() != "source_key")
    lines.append(f"ON CONFLICT (source_key) DO UPDATE SET\n  {updates};\n")
    lines.append("-- Retire anything not in the list above (including rows with no source_key).")
    lines.append("UPDATE exercises SET is_active = FALSE\nWHERE source_key IS NULL OR source_key NOT IN (")
    lines.append(",\n".join(f"  {q(e['key'])}" for e in rows) + "\n);")
    lines.append(FOOTER)
    TARGET.write_text("\n".join(lines), encoding="utf-8", newline="\n")
    # Same rows for tests of the plan engine (supabase/functions/_shared/plan).
    fixture = [
        {
            "id": i + 1, "source_key": e["key"], "exercise_name": e["name"], "urdu_name": e["urdu"],
            "met_value": e["met"], "kind": e["kind"], "muscles": e["muscles"], "equipment_tier": e["tier"],
            "place": e["place"], "level": e["level"], "loads": e["loads"], "impact": e["impact"],
            "position": e["position"], "risks": e["risks"], "excluded_for": e["excluded_for"],
            "dose_unit": e["dose_unit"], "default_sets": e["sets"], "default_reps": e["reps"],
            "default_seconds": e["seconds"], "default_minutes": e["minutes"], "easier_key": e["easier"],
            "harder_key": e["harder"], "cue": e["cue"],
        }
        for i, e in enumerate(rows)
    ]  # fmt: skip
    (HERE.parent / "out" / "exercises.json").write_text(
        json.dumps(fixture, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n"
    )
    print(f"wrote {TARGET.name}: {len(rows)} exercises ({len(workout)} for workouts)")


if __name__ == "__main__":
    main()
