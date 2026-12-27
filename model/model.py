"""Reference model of one Beeline round. Integers only, standard library only.

It is written for readability and follows docs/earlier/SPEC.md step by step. The contract uses a
faster method (running totals); `vectors.py` checks that both give identical results.
"""
from dataclasses import dataclass

UNIT = 10**7          # one token or one dollar
BPS = 10_000
STEP_BPS = 5
STEPS = 41            # 0.00% to 2.00%


@dataclass(frozen=True)
class Outcome:
    units: int = 0        # tokens sold
    cash: int = 0         # cash paid for them
    supply: int = 0       # tokens offered by accepted sellers
    cut: int = 0          # sellers whose limit is at least this step are accepted
    last: int = 0         # last buyer step reached
    last_cash: int = 0    # cash used in that step
    last_units: int = 0   # tokens bought in that step
    last_total: int = 0   # cash offered in that step


def price(nav, step):
    return nav * (BPS - step * STEP_BPS) // BPS


def totals(orders):
    out = [0] * STEPS
    for amount, step in orders:
        out[step] += amount
    return out


def fill(buys, nav, supply, top):
    """Fill buyers from the smallest discount up to step `top`."""
    left, cash, last, last_cash, last_units = supply, 0, 0, 0, 0
    for step in range(top + 1):
        capacity = buys[step] * UNIT // price(nav, step)
        take = min(capacity, left)
        if take == 0:
            continue
        used = buys[step] if take == capacity else take * price(nav, step) // UNIT
        cash += used
        left -= take
        last, last_cash, last_units = step, used, take
    return supply - left, cash, last, last_cash, last_units


def clear(sells, buys, nav):
    best = Outcome()
    for top in range(STEPS):
        if buys[top] == 0:
            continue
        for cut in range(STEPS):
            if sells[cut] == 0:
                continue                     # same sellers as the next step up
            supply = sum(sells[cut:])
            units, cash, last, last_cash, last_units = fill(buys, nav, supply, top)
            if units == 0:
                break
            # `cut` is the strictest limit still included: the average price must respect it
            if cash * UNIT * BPS >= units * nav * (BPS - cut * STEP_BPS):
                if (units, cash) > (best.units, best.cash):
                    best = Outcome(units, cash, supply, cut, last, last_cash, last_units, buys[last])
                break
    return best


def seller_payout(o, amount, step):
    """(cash, tokens returned)"""
    if o.units == 0 or step < o.cut:
        return 0, amount
    sold = -(-amount * o.units // o.supply)
    return amount * o.cash // o.supply, amount - sold


def buyer_payout(o, nav, amount, step):
    """(tokens, cash returned)"""
    if o.units == 0 or step > o.last:
        return 0, amount
    if step < o.last:
        return amount * UNIT // price(nav, step), 0
    spent = -(-amount * o.last_cash // o.last_total)
    return amount * o.last_units // o.last_total, amount - spent


def run(sellers, buyers, nav):
    o = clear(totals(sellers), totals(buyers), nav)
    return o, [seller_payout(o, *s) for s in sellers], [buyer_payout(o, nav, *b) for b in buyers]
