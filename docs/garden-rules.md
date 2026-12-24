# Garden rules

These are the rules the database enforces. The tests in
`supabase/tests/pglite/garden.test.ts` check each one. Days are Karachi dates.

## Plants and habits

| Plant (database `plant_type`) | Artwork folder | Grows on a day when…                                                                                                                                    |
| ----------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| mint                          | `bellflower`   | water reaches the day's target (8 glasses if no target is set)                                                                                          |
| cactus                        | `cactus`       | food was logged and every item is known to be low in sugar; unknown sugar does not count                                                                |
| wheat_stalk                   | `bamboo`       | the main goal is met: weight loss 70–100% of the calorie target, gain at or above it, muscle at the protein target, otherwise within ±10% of the target |
| sapling                       | `sunflower`    | at least 10 minutes of movement were logged                                                                                                             |
| succulent                     | `succulent`    | all four above on the same day                                                                                                                          |

## Growing

- **3 qualifying days** grow a plant fully. They do not have to be in a row.
- Missed days never undo growth, and plants never wilt or die.
- A fully grown plant goes to the permanent garden, and a new plant of that
  kind starts the next day.
- Deleting a log lowers the plant that is still growing. A plant already in
  the permanent garden stays there.
- Each past day is judged by the target in force on that day. Changing a
  target today does not rewrite old days.
- A board holds 25 plants. The 26th starts a second board, and so on.

## Fairness

- Logging the same day many times counts as one day.
- Logs may be dated up to one day ahead (time-zone slack), but a future day
  never counts until it arrives.
- One water entry is at most 10 glasses. The app logs one glass per tap.
- Users can only read their garden. Only the database's own trigger writes it.

## Streak

- A day is **active** when anything was logged: food, water, a workout or weight.
- Today does not break a streak until it is over.
- One missed day between two active days is a **rest day**. It keeps the
  streak but does not add to it. At most one rest day in any 7 days.
- Two missed days in a row end the streak.
- The streak is only a display. It never takes anything from the garden.

## Usual foods

The foods the user logged most in the last 60 days come first, most logged
first. Common staples (chapati, doodh patti, daal, rice, egg, dahi and others)
fill the rest of the list for someone new.

## Reminders

- Off until the user turns them on, either in Profile or from the banner
  after their first log.
- One a day at most, at the time the user picks, between 07:00 and 22:00.
- Sent only on a day with nothing logged yet. Plain words: no guilt, no
  urgency, no exclamation marks.
