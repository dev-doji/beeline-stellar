use soroban_sdk::{Address, Env, Vec};

use crate::clearing::{Totals, STEPS};
use crate::types::{Config, Error, Key, Order, Outcome, Round, Side, Status};

/// Keep entries for about 60 days after they were last written (5-second ledgers).
/// An entry that lapses is archived, not lost: a later transaction can restore it.
const KEEP: u32 = 60 * 17_280;
const RENEW_BELOW: u32 = KEEP - 17_280;

pub fn init(env: &Env, cfg: &Config, nav: i128) {
    env.storage().instance().set(&Key::Config, cfg);
    set_last_nav(env, nav);
    open_round(env, 1, env.ledger().timestamp() + cfg.round_secs);
}

pub fn config(env: &Env) -> Config {
    env.storage().instance().get(&Key::Config).unwrap()
}

pub fn last_nav(env: &Env) -> i128 {
    env.storage().instance().get(&Key::LastNav).unwrap()
}

pub fn set_last_nav(env: &Env, nav: i128) {
    env.storage().instance().set(&Key::LastNav, &nav);
}

pub fn current(env: &Env) -> u32 {
    env.storage().instance().get(&Key::Current).unwrap()
}

/// Make round `n` the current one.
pub fn open_round(env: &Env, n: u32, closes: u64) {
    let mut zeros = Vec::new(env);
    for _ in 0..STEPS {
        zeros.push_back(0i128);
    }
    let round = Round {
        opens: env.ledger().timestamp(),
        closes,
        status: Status::Open,
        sells: zeros.clone(),
        buys: zeros,
        outcome: Outcome::default(),
    };
    env.storage().instance().set(&Key::Current, &n);
    set_round(env, n, &round);
}

pub fn round(env: &Env, n: u32) -> Result<Round, Error> {
    env.storage().persistent().get(&Key::Round(n)).ok_or(Error::NoRound)
}

pub fn set_round(env: &Env, n: u32, round: &Round) {
    put(env, &Key::Round(n), round);
    env.storage().instance().extend_ttl(RENEW_BELOW, KEEP);
}

pub fn order(env: &Env, n: u32, owner: &Address, side: Side) -> Option<Order> {
    env.storage().persistent().get(&Key::Order(n, owner.clone(), side))
}

pub fn set_order(env: &Env, n: u32, owner: &Address, side: Side, order: &Order) {
    put(env, &Key::Order(n, owner.clone(), side), order);
}

pub fn remove_order(env: &Env, n: u32, owner: &Address, side: Side) {
    env.storage().persistent().remove(&Key::Order(n, owner.clone(), side));
}

pub fn to_totals(list: &Vec<i128>) -> Totals {
    let mut out = [0; STEPS];
    for (slot, amount) in out.iter_mut().zip(list.iter()) {
        *slot = amount;
    }
    out
}

fn put<V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &Key, value: &V) {
    env.storage().persistent().set(key, value);
    env.storage().persistent().extend_ttl(key, RENEW_BELOW, KEEP);
}
