//! A bill: sold below its face value, paying the face value on its end date. STAND-IN for a
//! government Treasury bill, for the test network. NOT AUDITED.
//!
//! The one promise that matters: every bill in someone's hands is fully paid for already. A sale
//! is refused unless the contract then holds the face value of every bill outstanding, and that
//! money cannot be taken out by anyone but the holders. So the issuer puts up the discount first.
//! (A real government would instead take the money and promise to pay.)
//!
//! The bill is a Stellar asset this contract administers, so holders can sell it to each other
//! on Stellar's exchange before the end date.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error,
    token::{StellarAssetClient, TokenClient},
    Address, Env, Symbol,
};

#[cfg(test)]
mod test;

const BPS: i128 = 10_000;
const UNIT: i128 = 10_000_000;
const MAX: i128 = 1_000_000_000 * UNIT;
const DAY: u32 = 17_280;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Terms {
    pub usdc: Address,
    pub bill: Address,
    /// Receives the sale fee, and may take out money no holder is owed.
    pub issuer: Address,
    /// USDC for one bill on the day it opened.
    pub start_price: i128,
    /// USDC paid for one bill on the end date.
    pub face: i128,
    pub opened: u64,
    pub matures: u64,
    /// Sale fee in basis points.
    pub fee: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Info {
    pub terms: Terms,
    /// USDC for one bill now.
    pub price: i128,
    pub outstanding: i128,
    /// How many more can be sold with the money put up so far.
    pub available: i128,
}

#[contracttype]
enum Key {
    Terms,
    Outstanding,
    Cash,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    BadTerms = 1,
    BadAmount = 2,
    Ended = 3,
    NotYet = 4,
    NotFunded = 5,
    PriceMoved = 6,
}

#[contractevent]
pub struct Moved {
    #[topic]
    pub who: Address,
    #[topic]
    pub what: Symbol,
    pub amount: i128,
}

#[contract]
pub struct Bill;

#[contractimpl]
impl Bill {
    pub fn __constructor(
        env: Env,
        usdc: Address,
        bill: Address,
        issuer: Address,
        start_price: i128,
        face: i128,
        matures: u64,
        fee: u32,
    ) {
        let opened = env.ledger().timestamp();
        let ok = start_price > 0 && start_price < face && face <= MAX && matures > opened && fee <= 200;
        if !ok {
            panic_with_error!(&env, Error::BadTerms);
        }
        let terms = Terms { usdc, bill, issuer, start_price, face, opened, matures, fee };
        env.storage().instance().set(&Key::Terms, &terms);
        env.storage().instance().set(&Key::Outstanding, &0i128);
        env.storage().instance().set(&Key::Cash, &0i128);
    }

    /// Allow an account to hold the bill, so it can buy one from another holder.
    pub fn open(env: Env, who: Address) {
        who.require_auth();
        StellarAssetClient::new(&env, &terms(&env).bill).set_authorized(&who, &true);
        keep(&env);
    }

    /// Put money up so that more bills can be sold.
    pub fn back(env: Env, from: Address, amount: i128) {
        from.require_auth();
        check(&env, amount);
        let t = terms(&env);
        save(&env, Key::Cash, read(&env, Key::Cash) + amount);
        TokenClient::new(&env, &t.usdc).transfer(&from, &env.current_contract_address(), &amount);
        moved(&env, &from, "back", amount);
    }

    /// Buy `units` new bills for no more than `most`, fee included. Returns what was paid.
    ///
    /// All of `most` is taken and the rest is sent straight back: the buyer signs for an exact
    /// sum, and the price keeps rising between signing and running.
    pub fn buy(env: Env, who: Address, units: i128, most: i128) -> i128 {
        who.require_auth();
        check(&env, units);
        check(&env, most);
        let t = terms(&env);
        if env.ledger().timestamp() >= t.matures {
            panic_with_error!(&env, Error::Ended);
        }
        let cost = up(units * price(&env, &t), UNIT);
        let fee = up(cost * t.fee as i128, BPS);
        if cost + fee > most {
            panic_with_error!(&env, Error::PriceMoved);
        }
        let outstanding = read(&env, Key::Outstanding) + units;
        let cash = read(&env, Key::Cash) + cost;
        if owed(&t, outstanding) > cash {
            panic_with_error!(&env, Error::NotFunded);
        }
        save(&env, Key::Outstanding, outstanding);
        save(&env, Key::Cash, cash);

        let me = env.current_contract_address();
        let usdc = TokenClient::new(&env, &t.usdc);
        usdc.transfer(&who, &me, &most);
        if most > cost + fee {
            usdc.transfer(&me, &who, &(most - cost - fee));
        }
        if fee > 0 {
            usdc.transfer(&me, &t.issuer, &fee);
        }
        let bill = StellarAssetClient::new(&env, &t.bill);
        bill.set_authorized(&who, &true);
        bill.mint(&who, &units);
        moved(&env, &who, "buy", units);
        cost + fee
    }

    /// From the end date: hand bills back and receive their face value. Returns the USDC paid.
    pub fn redeem(env: Env, who: Address, units: i128) -> i128 {
        who.require_auth();
        check(&env, units);
        let t = terms(&env);
        if env.ledger().timestamp() < t.matures {
            panic_with_error!(&env, Error::NotYet);
        }
        let paid = units * t.face / UNIT;
        save(&env, Key::Outstanding, read(&env, Key::Outstanding) - units);
        save(&env, Key::Cash, read(&env, Key::Cash) - paid);
        TokenClient::new(&env, &t.bill).burn(&who, &units);
        TokenClient::new(&env, &t.usdc).transfer(&env.current_contract_address(), &who, &paid);
        moved(&env, &who, "paid", paid);
        paid
    }

    /// Take out money that no holder is owed. Only the issuer can.
    pub fn take_surplus(env: Env) -> i128 {
        let t = terms(&env);
        t.issuer.require_auth();
        let cash = read(&env, Key::Cash);
        let surplus = cash - owed(&t, read(&env, Key::Outstanding));
        if surplus <= 0 {
            panic_with_error!(&env, Error::BadAmount);
        }
        save(&env, Key::Cash, cash - surplus);
        TokenClient::new(&env, &t.usdc).transfer(&env.current_contract_address(), &t.issuer, &surplus);
        surplus
    }

    pub fn info(env: Env) -> Info {
        let t = terms(&env);
        let price = price(&env, &t);
        let outstanding = read(&env, Key::Outstanding);
        let spare = read(&env, Key::Cash) - owed(&t, outstanding);
        // Each new bill brings its price and needs the rest of its face value from the spare.
        let gap = t.face - price;
        let available = if env.ledger().timestamp() >= t.matures || gap == 0 { 0 } else { spare.max(0) * UNIT / gap };
        Info { terms: t, price, outstanding, available }
    }
}

fn terms(env: &Env) -> Terms {
    env.storage().instance().get(&Key::Terms).unwrap()
}

fn read(env: &Env, key: Key) -> i128 {
    env.storage().instance().get(&key).unwrap()
}

fn keep(env: &Env) {
    // Long enough to outlast a year-long bill if anyone touches it now and then.
    env.storage().instance().extend_ttl(DAY * 90, DAY * 180);
}

fn save(env: &Env, key: Key, value: i128) {
    env.storage().instance().set(&key, &value);
    keep(env);
}

fn check(env: &Env, amount: i128) {
    if !(1..=MAX).contains(&amount) {
        panic_with_error!(env, Error::BadAmount);
    }
}

fn up(a: i128, b: i128) -> i128 {
    (a + b - 1) / b
}

fn owed(t: &Terms, units: i128) -> i128 {
    up(units * t.face, UNIT)
}

/// Rises evenly from the opening price to the face value.
fn price(env: &Env, t: &Terms) -> i128 {
    let now = env.ledger().timestamp().min(t.matures);
    let left = (t.matures - now) as i128;
    t.face - (t.face - t.start_price) * left / (t.matures - t.opened) as i128
}

fn moved(env: &Env, who: &Address, what: &str, amount: i128) {
    Moved { who: who.clone(), what: Symbol::new(env, what), amount }.publish(env);
}
