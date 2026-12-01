# Concept Prototype Report: Lantern Drift

Sample output written by GameSkill to show the shape of the report the skill produces; the game is made up.

## Hypothesis

Steering a boat by moving a lantern (the boat follows the light, with lag) is fun for 60 seconds without any goal besides avoiding rocks.

## Riskiest Assumption Tested

The lag between lantern and boat feels intentional, not like input delay.

## Approach

HTML path: one canvas page, mouse moves the lantern, the boat seeks it with 0.4 s smoothing. Built in 3 hours. No menus, no score, no sound.

## Result

4 of 5 testers kept playing past 60 s. Two described the lag as "drifting", one as "laggy controls".

## Metrics

| Metric | Target | Actual |
|---|---|---|
| Players past 60 s | 3 of 5 | 4 of 5 |
| Collisions in first 30 s | under 4 | 2.6 average |

## Recommendation: PIVOT

The core feel works but one tester read it as input delay: shorten smoothing to 0.25 s and add a visible rope between lantern and boat, then retest.

## If Proceeding

Not applicable yet.

## If Pivoting

Same question, new variant: rope visual plus 0.25 s smoothing. One more 3-hour build.

## If Killing

Not applicable.

## Lessons Learned

Lag reads as intent only when the player can see what causes it.
