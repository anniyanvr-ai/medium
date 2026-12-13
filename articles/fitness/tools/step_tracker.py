#!/usr/bin/env python3
"""
Dead-simple 30-day step tracker. No deps, CSV is the source of truth.

Log one row a day:
  python3 step_tracker.py log --steps 10432 --sleep 6.5 --energy 7 --deep 3.5 --notes "walked at lunch"

See the week-by-week table + a data check:
  python3 step_tracker.py report

CSV lives next to this script by default (steps.csv).
"""
import argparse
import csv
import datetime as dt
import pathlib
import statistics

FIELDS = ["date", "steps", "sleep_h", "energy", "deep_work_h", "notes"]
CSV_PATH = pathlib.Path(__file__).with_name("steps.csv")
GOAL = 10_000


def load(path):
    if not path.exists():
        return []
    with path.open(newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def log_row(path, steps, sleep, energy, deep, notes, day=None):
    day = day or dt.date.today().isoformat()
    rows = load(path)
    if any(r["date"] == day for r in rows):
        raise SystemExit(f"{day} already logged. Edit {path} if you need to fix it.")
    rows.append({"date": day, "steps": steps, "sleep_h": sleep,
                 "energy": energy, "deep_work_h": deep, "notes": notes})
    rows.sort(key=lambda r: r["date"])
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(rows)
    print(f"logged {day}: {steps} steps")


def week_of(date_str, start):
    return (dt.date.fromisoformat(date_str) - start).days // 7 + 1


def report(path):
    rows = load(path)
    if not rows:
        raise SystemExit(f"no data in {path}. Log a day first.")
    start = dt.date.fromisoformat(rows[0]["date"])
    for r in rows:
        r["week"] = week_of(r["date"], start)
        r["steps"] = int(r["steps"])
        r["sleep_h"] = float(r["sleep_h"])
        r["energy"] = int(r["energy"])
        r["deep_work_h"] = float(r["deep_work_h"])

    print(f"| Week | Days | Avg steps | Days ≥ {GOAL} | Avg sleep | Avg energy | Deep work |")
    print("|---|---|---|---|---|---|---|")
    weeks = sorted({r["week"] for r in rows})
    for w in weeks:
        part = [r for r in rows if r["week"] == w]
        avg_steps = statistics.mean(r["steps"] for r in part)
        hit = sum(r["steps"] >= GOAL for r in part)
        print(f"| {w} | {len(part)} | {avg_steps:,.0f} | {hit}/{len(part)} | "
              f"{statistics.mean(r['sleep_h'] for r in part):.1f}h | "
              f"{statistics.mean(r['energy'] for r in part):.1f} | "
              f"{statistics.mean(r['deep_work_h'] for r in part):.1f}h |")

    all_steps = [r["steps"] for r in rows]
    print(f"\n{len(rows)} days logged · {sum(all_steps):,} steps total · "
          f"{sum(s >= GOAL for s in all_steps)}/{len(rows)} days at goal")

    # correlation that actually matters for this experiment
    if len(rows) >= 5:
        pairs = [(r["steps"], r["energy"]) for r in rows]
        xs, ys = [p[0] for p in pairs], [p[1] for p in pairs]
        if len(set(xs)) > 1 and len(set(ys)) > 1:
            print(f"steps vs next-day energy: r = {statistics.correlation(xs, ys):+.2f} "
                  f"(n={len(pairs)}, not proof, just a hint)")


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)

    lg = sub.add_parser("log")
    lg.add_argument("--steps", type=int, required=True)
    lg.add_argument("--sleep", type=float, required=True, help="hours slept")
    lg.add_argument("--energy", type=int, required=True, choices=range(1, 11))
    lg.add_argument("--deep", type=float, required=True, help="deep work hours")
    lg.add_argument("--notes", default="")
    lg.add_argument("--date", help="YYYY-MM-DD, defaults to today")
    lg.add_argument("--csv", type=pathlib.Path, default=CSV_PATH)

    rp = sub.add_parser("report")
    rp.add_argument("--csv", type=pathlib.Path, default=CSV_PATH)

    a = p.parse_args()
    if a.cmd == "log":
        log_row(a.csv, a.steps, a.sleep, a.energy, a.deep, a.notes, a.date)
    else:
        report(a.csv)


if __name__ == "__main__":
    main()
