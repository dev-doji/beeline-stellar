"""Write random rounds and their expected results for the Rust cross-check.

    python model/vectors.py          write contracts/exit/testdata/vectors.txt
    python model/vectors.py --check  fail if that file is out of date

One round per line:  nav | sellers | buyers | outcome | seller payouts | buyer payouts
"""
import random
import sys
from pathlib import Path

from model import STEPS, UNIT, run

FILE = Path(__file__).resolve().parent.parent / "contracts" / "exit" / "testdata" / "vectors.txt"


def orders(rng, biggest):
    few = rng.random() < 0.5
    steps = [rng.randrange(STEPS) for _ in range(3)]
    return [(rng.randint(1, biggest), rng.choice(steps) if few else rng.randrange(STEPS))
            for _ in range(rng.randint(0 if rng.random() < 0.05 else 1, 8))]


def line(rng):
    nav = rng.randint(UNIT // 100, 200 * UNIT) if rng.random() < 0.3 else rng.randint(UNIT * 9 // 10, UNIT * 12 // 10)
    biggest = rng.choice([50, 10**6, 10**12, 10**17])
    sellers, buyers = orders(rng, biggest), orders(rng, rng.choice([biggest, biggest * 3, max(1, biggest // 5)]))
    o, s, b = run(sellers, buyers, nav)
    pairs = lambda rows: ",".join(f"{x}:{y}" for x, y in rows)
    out = ",".join(str(x) for x in (o.units, o.cash, o.supply, o.cut, o.last, o.last_cash, o.last_units, o.last_total))
    return "|".join([str(nav), pairs(sellers), pairs(buyers), out, pairs(s), pairs(b)])


def build(count=1500):
    rng = random.Random(20261224)
    return "\n".join(line(rng) for _ in range(count)) + "\n"


if __name__ == "__main__":
    text = build()
    if "--check" in sys.argv:
        if FILE.read_text() != text:
            sys.exit("vectors.txt is out of date: run python model/vectors.py")
        print("vectors.txt is up to date")
    else:
        FILE.write_text(text, newline="\n")
        print(f"wrote {len(text.splitlines())} rounds")
