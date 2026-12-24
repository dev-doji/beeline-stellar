//! Matching and payout arithmetic. No storage and no host calls, so it can be read and
//! tested on its own. `model/model.py` is the same rule written the slow, obvious way.

use crate::types::Outcome;

/// One token or one dollar. Fund token, USDC and prices all use 7 decimals.
pub const UNIT: i128 = 10_000_000;
pub const BPS: i128 = 10_000;
/// Discounts run from 0 to 200 basis points in steps of 5.
pub const STEP_BPS: i128 = 5;
pub const STEPS: usize = 41;

/// Upper bound on any one step's total, and on the fund value. Together they keep every
/// product below well inside `i128`.
pub const MAX_TOTAL: i128 = 100_000_000_000 * UNIT;
pub const MAX_NAV: i128 = 100_000 * UNIT;
pub const MIN_NAV: i128 = UNIT / 1_000;

pub type Totals = [i128; STEPS];

/// What a buyer at `step` pays for one token.
pub fn price(nav: i128, step: usize) -> i128 {
    nav * (BPS - step as i128 * STEP_BPS) / BPS
}

/// Match one round. Sellers all get the average price; buyers pay their own discount,
/// smallest first. Chooses the result that sells most tokens, then the one paying more.
pub fn clear(sells: &Totals, buys: &Totals, nav: i128) -> Outcome {
    // Running totals, so that filling any amount needs one lookup instead of a full walk.
    let mut units_to = [0i128; STEPS]; // tokens that buyers up to and including a step can take
    let mut cash_to = [0i128; STEPS]; //  what they pay for them
    let (mut units, mut cash) = (0, 0);
    for step in 0..STEPS {
        let capacity = buys[step] * UNIT / price(nav, step);
        if capacity > 0 {
            units += capacity;
            cash += buys[step];
        }
        units_to[step] = units;
        cash_to[step] = cash;
    }
    let mut supply_from = [0i128; STEPS]; // tokens from sellers whose limit is at least a step
    let mut supply = 0;
    for step in (0..STEPS).rev() {
        supply += sells[step];
        supply_from[step] = supply;
    }

    let mut best = Outcome::default();
    for top in 0..STEPS {
        if buys[top] == 0 {
            continue;
        }
        for cut in 0..STEPS {
            if sells[cut] == 0 {
                continue; // same sellers as the next step up
            }
            let found = fill(buys, nav, &units_to, &cash_to, supply_from[cut], top);
            if found.units == 0 {
                break;
            }
            // `cut` is the strictest limit still included, so the average must respect it.
            let limit = BPS - cut as i128 * STEP_BPS;
            if found.cash * UNIT * BPS >= found.units * nav * limit {
                if (found.units, found.cash) > (best.units, best.cash) {
                    best = Outcome { cut: cut as u32, ..found };
                }
                break;
            }
        }
    }
    best
}

/// Sell up to `supply` tokens to the buyers at steps `0..=top`.
fn fill(
    buys: &Totals,
    nav: i128,
    units_to: &Totals,
    cash_to: &Totals,
    supply: i128,
    top: usize,
) -> Outcome {
    let units = supply.min(units_to[top]);
    if units == 0 {
        return Outcome::default();
    }
    // The first step at which the running total covers `units` is the last one reached.
    let mut last = 0;
    while units_to[last] < units {
        last += 1;
    }
    let (units_before, cash_before) = match last {
        0 => (0, 0),
        n => (units_to[n - 1], cash_to[n - 1]),
    };
    let last_units = units - units_before;
    let last_cash = if units == units_to[last] {
        buys[last]
    } else {
        last_units * price(nav, last) / UNIT
    };
    Outcome {
        nav,
        units,
        cash: cash_before + last_cash,
        supply,
        cut: 0,
        last: last as u32,
        last_cash,
        last_units,
        last_total: buys[last],
    }
}

/// `(cash, tokens returned)`. Rounds in the contract's favour both ways.
pub fn seller_payout(o: &Outcome, amount: i128, step: u32) -> (i128, i128) {
    if o.units == 0 || step < o.cut {
        return (0, amount);
    }
    let sold = div_up(amount * o.units, o.supply);
    (amount * o.cash / o.supply, amount - sold)
}

/// `(tokens, cash returned)`. Rounds in the contract's favour both ways.
pub fn buyer_payout(o: &Outcome, amount: i128, step: u32) -> (i128, i128) {
    if o.units == 0 || step > o.last {
        return (0, amount);
    }
    if step < o.last {
        return (amount * UNIT / price(o.nav, step as usize), 0);
    }
    let spent = div_up(amount * o.last_cash, o.last_total);
    (amount * o.last_units / o.last_total, amount - spent)
}

/// Division of non-negative numbers, rounded up.
fn div_up(a: i128, b: i128) -> i128 {
    (a + b - 1) / b
}
