# Desk Dev, 12 Hours Sitting: I'm Walking 10K Steps for 30 Days (Day 1 Baseline)

Subtitle: No gym, no app subscription, no new wearable — just a CSV, 40 lines of Python, and 30 days of walking

**Published:** 2026-11-13 | **Pillar:** Fitness Experiments | **Status:** DRAFT → Medium ready

**Tags:** fitness, health, productivity, python, habits

---

## The 6pm Problem

At 6pm on a normal Tuesday I had written maybe 200 lines of code, answered Slack, and sat in the same chair since 8:30am. My phone said 2,8xx steps. Most of those were to the kitchen.

I'm not training for anything. I don't want a marathon or a six-pack. I want to stop ending every workday with a sore lower back, a foggy head, and the vague feeling that my body is a separate project I keep postponing.

So I picked the least interesting intervention possible: **10,000 steps a day, every day, for 30 days.** No gym. No running plan. No diet overhaul. One variable, tracked honestly.

This is the Day 1 post — the rules, the baseline, and the tracker. On Day 30 I'll publish what actually changed, including the weeks that fall apart.

---

## Why This Is a Dev Problem, Not a Fitness Problem

I've started "get fit" plans before. They died the same way: a gym session that ate 90 minutes including travel, so it became a twice-a-week thing, then a once-a-week thing, then a cancelled membership.

Walking is the only exercise that fits inside a developer's day without stealing from it:

- **It's interruptible.** A 12-minute walk is a valid unit of exercise. A 12-minute gym session is not.
- **It pairs with thinking.** Half my best debugging ideas happen away from the keyboard. Walking is a context switch that doesn't cost focus.
- **It has no recovery tax.** No DOMS, no "I'm too wrecked to work tomorrow" day.
- **It's measurable without a subscription.** Step count is the least gatekept health metric that exists.

The real experiment isn't whether walking is good for you. We know it is. The experiment is whether a 12-hour-sitting knowledge worker can hit a movement floor **on deadline weeks, travel weeks, and sick weeks** without needing motivation.

---

## The Rules

1. **10,000 steps minimum, every day, 30 days.** Walked, not "moved around the apartment."
2. **No gym, no classes, no equipment.** If it needs a commute, it's out of scope.
3. **Walks are allowed to be boring.** Same loop, podcast optional. Novelty is not the point.
4. **Log it the same night, even on a bad day.** Missing data counts as a data point.
5. **No catching up.** If I miss a day, I don't walk 20k the next day. Missed means missed, and it goes in the table.

Rule 5 matters more than it looks. Every previous attempt turned into debt management — one skipped day, then a heroic double day, then a blowup. The streak isn't the goal; the floor is.

---

## Baseline (Measured Before Day 1)

I measured this on Sunday night, before starting. Fill your own numbers in — the comparison is only useful against *your* baseline, not mine.

| Metric | My baseline | How I measured it |
|---|---|---|
| Avg steps/day, last 7 days | ⟨2,9xx⟩ | phone Health app, weekly average |
| Resting heart rate | ⟨xx⟩ bpm | watch, morning reading |
| Avg sleep | ⟨6h xx⟩ | same app, 7-day average |
| Afternoon energy (3pm, 1–10) | ⟨x⟩ | self-report, same time daily |
| Deep work hours/day | ⟨x.x⟩ | timer, not vibes |
| Water / caffeine | not tracked | deliberately out of scope |

Why energy at 3pm specifically? Because that's the crash window. If walking does anything for a desk worker, it should show up there first — either as a smaller crash or a later one.

---

## The Tracker: 40 Lines, No App

I've tried three habit apps. All of them optimize for the streak animation, not for answering "did this actually change anything?" So the tracker is a CSV and a script.

Columns: `date, steps, sleep_h, energy, deep_work_h, notes`.

```bash
python3 step_tracker.py log --steps 10432 --sleep 6.5 --energy 7 --deep 3.5 --notes "walk at lunch, 2 calls on foot"
python3 step_tracker.py report
```

The report gives week-level aggregates, not a motivational graph:

```
| Week | Days | Avg steps | Days ≥ 10000 | Avg sleep | Avg energy | Deep work |
|---|---|---|---|---|---|---|
| 1 | 3 | 8,633 | 2/3 | 6.2h | 6.0 | 3.5h |

3 days logged · 25,900 steps total · 2/3 days at goal
```

Two deliberate design choices:

- **One row per day, appended, deduped by date.** If I already logged today, the script refuses instead of silently adding a second row. Bad data is worse than no data.
- **The correlation only prints after 5 days and says "not proof."** With n=5 you can find a correlation between steps and the phase of the moon. I'd rather the tool be honest than motivating.

Full script: `articles/fitness/tools/step_tracker.py` — stdlib only, no install.

> If you're on Apple Health or Whoop, don't hand-enter this. Export the data once a week and append it. I'm doing manual entry for 30 days specifically because it forces me to look at the numbers daily. The Healthcare Hub version of this will ingest from the APIs instead.

---

## First 72 Hours

**Monday — the easy day.** New experiment energy, walked at lunch and after dinner, cleared the goal. What I noticed wasn't fitness, it was schedule: the lunch walk split the day into two work blocks, and the afternoon block felt shorter. N=1, and it was day one, so this means nothing yet.

**Tuesday — the real test.** Back-to-back meetings, no lunch gap. By 5pm I was around ⟨x,xxx⟩ steps, which meant 25 minutes of walking after work in the dark. I did it, but I resented it. This is the failure mode I expect in week 3, not week 1.

**Wednesday — the interesting one.** Walked twice, once aimless. Came back with the fix for a bug I'd been staring at since Monday. That's the effect I actually care about: not calories, but **forced disconnection from the problem**.

Sleep so far: ⟨6.x⟩h average, unchanged. Energy at 3pm: ⟨x⟩ vs ⟨x⟩ baseline. Too early to call, and I'm not going to pretend three days is a trend.

---

## What I'm Measuring (And What Would Make Me Quit)

Primary: **days at goal out of 30.** That's the only metric with a clear pass/fail.

Secondary, and more interesting:

- **Steps vs next-day energy.** Does moving more today make tomorrow better, or just make today longer?
- **Steps vs deep work hours.** The uncomfortable possibility: walking eats focus time instead of improving it.
- **Weekend collapse.** Desk workers often hit goals on weekdays and do 800 steps on Sunday. If that happens, the 30-day average is a lie.
- **Sleep debt.** If steps go up and sleep goes down, I'm just trading one deficit for another.

Kill criteria, decided in advance so I can't rationalize later: if deep work drops below baseline for two consecutive weeks **and** energy doesn't improve, the experiment failed and I'll say so in the Day 30 post.

---

## Who Should Try This

**Try it if** you sit 8+ hours, your step count is under 4k, and every fitness plan you've started required a commute. The barrier here is 12 minutes, not 90.

**Skip it if** you already lift or run 3+ times a week — you don't need a walking floor, you need recovery. Also skip it if the appeal is weight loss. 10k steps burns less than people think, and I'm not changing my diet, so any weight change here would be noise.

---

## Day 30

In four weeks I'll publish the full table: every day, including the misses, plus the charts, the weeks that broke, and whether the 3pm crash moved.

If you want to run it alongside me, the script is in the repo. Log Day 1 today, baseline first, and don't catch up on missed days.

**Next in this series:** the 30-day results post, and then *Building a Healthcare Hub* — where this CSV becomes an actual ingest pipeline for Apple Health and Whoop data instead of a file I type into.

---
**Internal links to add on Medium:** *Building Healthcare Hub: Apple Health + Whoop + Labs* (Pillar 3) · *I Built My Own Workout Logger Because Apps Suck* (Pillar 4, Week 3).
**Cover image idea:** phone step count at 2,8xx next to the open CSV in a terminal. Ugly on purpose.
**Before publishing:** fill the six ⟨…⟩ numbers (baseline + Days 1–3). Everything else is ready.
