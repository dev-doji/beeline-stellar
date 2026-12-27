//! Borrow USDC against tokenized assets without selling them, and earn by lending that USDC.
//!
//! One pool of USDC. Each loan is backed by one kind of asset and stands alone. NOT AUDITED:
//! it is for the test network. The asset's value comes from a SEP-40 feed that is trusted
//! completely.
//!
//! Who pays whom:
//!  - a borrower pays a one-off fee when borrowing, then interest for as long as they owe;
//!  - a borrower also chooses how long to borrow for. The longer the term, the higher the extra
//!    rate, which is charged for the whole term at once and is not given back for repaying early;
//!  - lenders get the interest, less the share kept as reserves;
//!  - reserves cover losses first, and what is left is Beeline's to collect;
//!  - if a loan gets too big for its collateral, or is still owed after its term and a few days'
//!    grace, anyone may repay it and take collateral worth a
//!    little more than they paid. Beeline takes a part of that margin in USDC.
#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractevent, contractimpl, contracttype,
    panic_with_error, token::TokenClient, Address, Env, Symbol, Vec,
};

#[cfg(test)]
mod test;

const BPS: i128 = 10_000;
const YEAR: i128 = 365 * 24 * 60 * 60;
/// Scale of the borrow index.
const SCALE: i128 = 1_000_000_000_000;
/// One unit of USDC or of an asset (7 decimals).
const UNIT: i128 = 10_000_000;
/// The most any single amount may be, which keeps every product well inside i128.
const MAX: i128 = 1_000_000_000_000 * UNIT;
const DAY: u32 = 17_280;
/// How long after its due date a loan is left alone, in seconds.
const GRACE: u64 = 3 * 24 * 60 * 60;

/// SEP-40 types.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Asset {
    Stellar(Address),
    Other(Symbol),
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[contractclient(name = "FeedClient")]
pub trait Feed {
    fn lastprice(env: Env, asset: Asset) -> Option<PriceData>;
    fn decimals(env: Env) -> u32;
}

/// A length of loan on offer.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Term {
    pub days: u32,
    /// Yearly interest on top of the pool's rate, charged for the whole term when borrowing.
    pub extra: u32,
}

/// Every rate and share is in basis points (1/100 of a percent).
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub usdc: Address,
    pub feed: Address,
    /// May collect reserves. It can do nothing else.
    pub treasury: Address,
    /// Yearly interest when nothing is borrowed.
    pub base_rate: u32,
    /// Added gradually until `kink` of the pool is lent out.
    pub slope: u32,
    pub kink: u32,
    /// Added steeply beyond `kink`, so that lenders can still get out.
    pub jump: u32,
    /// Share of interest kept as reserves.
    pub reserve_share: u32,
    /// One-off fee on each amount borrowed, added to the debt.
    pub borrow_fee: u32,
    /// Extra collateral value whoever repays a bad loan receives.
    pub bonus: u32,
    /// Part of the repaid amount that goes to reserves, paid by the liquidator out of the bonus.
    pub liquidation_fee: u32,
    pub price_max_age: u64,
    pub min_supply: i128,
    pub min_borrow: i128,
    pub terms: Vec<Term>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Collateral {
    pub asset: Address,
    /// Most that can be borrowed, as a share of the collateral's value.
    pub max_loan: u32,
    /// Above this share the loan can be closed by anyone.
    pub limit: u32,
}

#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
struct Totals {
    cash: i128,
    /// Sum of every loan, in units of the index.
    scaled_debt: i128,
    reserves: i128,
    shares: i128,
    index: i128,
    time: u64,
}

#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
struct Loan {
    collateral: i128,
    scaled_debt: i128,
    /// When it must be repaid by. Zero if nothing is owed.
    due: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pool {
    /// USDC in the pool now.
    pub cash: i128,
    pub borrowed: i128,
    pub reserves: i128,
    pub shares: i128,
    /// What all lenders' shares are worth together.
    pub lenders: i128,
    pub borrow_rate: u32,
    pub supply_rate: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Position {
    pub collateral: i128,
    pub debt: i128,
    /// Zero if there is no usable price.
    pub price: i128,
    /// How much more can be borrowed now, before the fee and the term's interest.
    pub can_borrow: i128,
    /// The loan can be closed if the price falls below this.
    pub close_price: i128,
    /// When the loan must be repaid by. Zero if nothing is owed.
    pub due: u64,
}

#[contracttype]
enum Key {
    Config,
    Collaterals,
    Totals,
    Shares(Address),
    Loan(Address, Address),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    BadConfig = 1,
    BadAmount = 2,
    UnknownAsset = 3,
    NoPrice = 4,
    TooMuch = 5,
    NotEnoughCash = 6,
    NothingThere = 7,
    Healthy = 8,
    BadTerm = 9,
    Overdue = 10,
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
pub struct Lend;

#[contractimpl]
impl Lend {
    pub fn __constructor(env: Env, config: Config, collaterals: Vec<Collateral>) {
        let c = &config;
        let rates_ok = c.kink > 0
            && (c.kink as i128) < BPS
            && c.base_rate <= 10_000
            && c.slope <= 10_000
            && c.jump <= 50_000;
        let fees_ok = (c.reserve_share as i128) < BPS
            && c.borrow_fee <= 500
            && c.bonus <= 2_000
            && c.liquidation_fee <= c.bonus;
        let small_ok = c.min_supply > 0 && c.min_borrow > 0 && c.price_max_age > 0;
        if !(rates_ok && fees_ok && small_ok) {
            panic_with_error!(&env, Error::BadConfig);
        }
        let terms_ok = !c.terms.is_empty() && c.terms.iter().all(|t| t.days > 0 && t.days <= 365 && t.extra <= 5_000);
        if !terms_ok {
            panic_with_error!(&env, Error::BadConfig);
        }
        for item in collaterals.iter() {
            // At the limit the collateral must still cover the debt and the bonus.
            let covered = item.limit as i128 * (BPS + c.bonus as i128) < BPS * BPS;
            if !(item.max_loan > 0 && item.max_loan < item.limit && covered) {
                panic_with_error!(&env, Error::BadConfig);
            }
        }
        let start = Totals { index: SCALE, time: env.ledger().timestamp(), ..Totals::default() };
        let store = env.storage().instance();
        store.set(&Key::Config, &config);
        store.set(&Key::Collaterals, &collaterals);
        store.set(&Key::Totals, &start);
    }

    /// Lend USDC to the pool. Returns the shares received.
    pub fn supply(env: Env, who: Address, amount: i128) -> i128 {
        who.require_auth();
        let cfg = config(&env);
        check_amount(&env, amount);
        if amount < cfg.min_supply {
            panic_with_error!(&env, Error::BadAmount);
        }
        let mut t = accrued(&env, &cfg);
        let shares = if t.shares == 0 { amount } else { amount * t.shares / lenders(&t) };
        if shares <= 0 {
            panic_with_error!(&env, Error::BadAmount);
        }
        t.shares += shares;
        t.cash += amount;
        save_shares(&env, &who, shares_of(&env, &who) + shares);
        save_totals(&env, &t);
        TokenClient::new(&env, &cfg.usdc).transfer(&who, &env.current_contract_address(), &amount);
        moved(&env, &who, "supply", amount);
        shares
    }

    /// Give shares back for USDC. Returns the USDC paid.
    pub fn withdraw(env: Env, who: Address, shares: i128) -> i128 {
        who.require_auth();
        let cfg = config(&env);
        let held = shares_of(&env, &who);
        if shares <= 0 || shares > held {
            panic_with_error!(&env, Error::NothingThere);
        }
        let mut t = accrued(&env, &cfg);
        let amount = shares * lenders(&t) / t.shares;
        if amount > t.cash {
            panic_with_error!(&env, Error::NotEnoughCash);
        }
        t.shares -= shares;
        t.cash -= amount;
        save_shares(&env, &who, held - shares);
        save_totals(&env, &t);
        pay(&env, &cfg.usdc, &who, amount);
        moved(&env, &who, "withdraw", amount);
        amount
    }

    /// Put up `collateral` and borrow `amount` of USDC for `days`. Either may be zero: add
    /// collateral to a loan, or borrow more against what is already there. Borrowing more starts
    /// the chosen term again for the whole loan, and the term's interest is charged on all of it.
    pub fn borrow(env: Env, who: Address, asset: Address, collateral: i128, amount: i128, days: u32) {
        who.require_auth();
        let cfg = config(&env);
        let terms = terms(&env, &asset);
        check_amount(&env, collateral);
        check_amount(&env, amount);
        if collateral == 0 && amount == 0 {
            panic_with_error!(&env, Error::BadAmount);
        }
        let mut t = accrued(&env, &cfg);
        let mut loan = loan_of(&env, &who, &asset);
        loan.collateral += collateral;
        if amount > 0 {
            if amount < cfg.min_borrow {
                panic_with_error!(&env, Error::BadAmount);
            }
            if amount > t.cash {
                panic_with_error!(&env, Error::NotEnoughCash);
            }
            let price = price(&env, &cfg, &asset).unwrap_or_else(|| panic_with_error!(&env, Error::NoPrice));
            let term = cfg.terms.iter().find(|term| term.days == days).unwrap_or_else(|| panic_with_error!(&env, Error::BadTerm));
            if overdue(&env, &loan) {
                panic_with_error!(&env, Error::Overdue);
            }
            let fee = up(amount * cfg.borrow_fee as i128, BPS);
            // The term's interest is shared like other interest: part to reserves, the rest to lenders.
            let interest = up((owed(&loan, &t) + amount) * term.extra as i128 * days as i128, BPS * 365);
            let added = up((amount + fee + interest) * SCALE, t.index);
            loan.due = env.ledger().timestamp() + days as u64 * 24 * 60 * 60;
            loan.scaled_debt += added;
            t.scaled_debt += added;
            t.cash -= amount;
            t.reserves += fee + interest * cfg.reserve_share as i128 / BPS;
            if owed(&loan, &t) > value(loan.collateral, price) * terms.max_loan as i128 / BPS {
                panic_with_error!(&env, Error::TooMuch);
            }
        }
        save_loan(&env, &who, &asset, &loan);
        save_totals(&env, &t);
        if collateral > 0 {
            TokenClient::new(&env, &asset).transfer(&who, &env.current_contract_address(), &collateral);
        }
        if amount > 0 {
            pay(&env, &cfg.usdc, &who, amount);
        }
        moved(&env, &who, "borrow", amount);
    }

    /// Pay back up to `amount`. Paying everything returns all the collateral. Works with no price.
    ///
    /// All of `amount` is taken and what is not owed is sent straight back. The borrower signs for
    /// an exact sum, and interest keeps growing between signing and running.
    pub fn repay(env: Env, who: Address, asset: Address, amount: i128) -> i128 {
        who.require_auth();
        let cfg = config(&env);
        terms(&env, &asset);
        check_amount(&env, amount);
        let mut t = accrued(&env, &cfg);
        let mut loan = loan_of(&env, &who, &asset);
        let debt = owed(&loan, &t);
        if amount == 0 || debt == 0 {
            panic_with_error!(&env, Error::NothingThere);
        }
        let paid = amount.min(debt);
        let back = if paid == debt {
            t.scaled_debt -= loan.scaled_debt;
            loan.scaled_debt = 0;
            loan.due = 0;
            core::mem::take(&mut loan.collateral)
        } else {
            let less = paid * SCALE / t.index;
            loan.scaled_debt -= less;
            t.scaled_debt -= less;
            0
        };
        t.cash += paid;
        save_loan(&env, &who, &asset, &loan);
        save_totals(&env, &t);
        take_up_to(&env, &cfg.usdc, &who, amount, paid);
        if back > 0 {
            pay(&env, &asset, &who, back);
        }
        moved(&env, &who, "repay", paid);
        paid
    }

    /// Take collateral back, keeping the loan within what it may be.
    pub fn take_back(env: Env, who: Address, asset: Address, amount: i128) {
        who.require_auth();
        let cfg = config(&env);
        let terms = terms(&env, &asset);
        let t = accrued(&env, &cfg);
        let mut loan = loan_of(&env, &who, &asset);
        if amount <= 0 || amount > loan.collateral {
            panic_with_error!(&env, Error::NothingThere);
        }
        loan.collateral -= amount;
        let debt = owed(&loan, &t);
        if debt > 0 {
            let price = price(&env, &cfg, &asset).unwrap_or_else(|| panic_with_error!(&env, Error::NoPrice));
            if debt > value(loan.collateral, price) * terms.max_loan as i128 / BPS {
                panic_with_error!(&env, Error::TooMuch);
            }
        }
        save_loan(&env, &who, &asset, &loan);
        save_totals(&env, &t);
        pay(&env, &asset, &who, amount);
        moved(&env, &who, "takeback", amount);
    }

    /// Close a loan that has passed its limit, or is still owed after its due date and grace. The caller repays it and receives collateral worth
    /// the debt plus the bonus; what is left stays with the borrower. If the collateral is worth
    /// less than that, the caller pays less and the shortfall comes out of reserves.
    ///
    /// `most` is the most the caller will pay; what is not needed is sent straight back.
    pub fn liquidate(env: Env, caller: Address, who: Address, asset: Address, most: i128) {
        caller.require_auth();
        let cfg = config(&env);
        let terms = terms(&env, &asset);
        let mut t = accrued(&env, &cfg);
        let mut loan = loan_of(&env, &who, &asset);
        let debt = owed(&loan, &t);
        let price = price(&env, &cfg, &asset).unwrap_or_else(|| panic_with_error!(&env, Error::NoPrice));
        let worth = value(loan.collateral, price);
        if debt == 0 || (debt <= worth * terms.limit as i128 / BPS && !overdue(&env, &loan)) {
            panic_with_error!(&env, Error::Healthy);
        }
        let wanted = up(debt * (BPS + cfg.bonus as i128), BPS);
        let (repaid, taken) = if wanted <= worth {
            (debt, (wanted * UNIT / price).min(loan.collateral))
        } else {
            (worth * BPS / (BPS + cfg.bonus as i128), loan.collateral)
        };
        let fee = repaid * cfg.liquidation_fee as i128 / BPS;
        check_amount(&env, most);
        if repaid + fee > most {
            panic_with_error!(&env, Error::TooMuch);
        }
        loan.collateral -= taken;
        // The whole loan is gone, whether or not all of it was paid.
        t.scaled_debt -= loan.scaled_debt;
        loan.scaled_debt = 0;
        loan.due = 0;
        t.cash += repaid + fee;
        t.reserves += fee;
        // A shortfall is met from reserves; lenders only lose what reserves cannot cover.
        t.reserves -= (debt - repaid).min(t.reserves);
        save_loan(&env, &who, &asset, &loan);
        save_totals(&env, &t);
        take_up_to(&env, &cfg.usdc, &caller, most, repaid + fee);
        pay(&env, &asset, &caller, taken);
        moved(&env, &who, "closed", repaid);
    }

    /// Beeline's earnings so far, as far as the pool has the cash.
    pub fn collect(env: Env) -> i128 {
        let cfg = config(&env);
        cfg.treasury.require_auth();
        let mut t = accrued(&env, &cfg);
        let amount = t.reserves.min(t.cash);
        if amount <= 0 {
            panic_with_error!(&env, Error::NothingThere);
        }
        t.reserves -= amount;
        t.cash -= amount;
        save_totals(&env, &t);
        pay(&env, &cfg.usdc, &cfg.treasury, amount);
        moved(&env, &cfg.treasury, "collect", amount);
        amount
    }

    pub fn pool(env: Env) -> Pool {
        let cfg = config(&env);
        let t = accrued(&env, &cfg);
        let borrowed = debt_total(&t);
        let borrow_rate = rate(&cfg, t.cash, borrowed);
        let lenders = lenders(&t);
        let supply_rate = if lenders == 0 {
            0
        } else {
            (borrow_rate as i128 * borrowed / lenders * (BPS - cfg.reserve_share as i128) / BPS) as u32
        };
        Pool { cash: t.cash, borrowed, reserves: t.reserves, shares: t.shares, lenders, borrow_rate, supply_rate }
    }

    /// A lender's shares and what they are worth now.
    pub fn lent(env: Env, who: Address) -> (i128, i128) {
        let t = accrued(&env, &config(&env));
        let shares = shares_of(&env, &who);
        let worth = if shares == 0 { 0 } else { shares * lenders(&t) / t.shares };
        (shares, worth)
    }

    pub fn position(env: Env, who: Address, asset: Address) -> Position {
        let cfg = config(&env);
        let terms = terms(&env, &asset);
        let t = accrued(&env, &cfg);
        let loan = loan_of(&env, &who, &asset);
        let debt = owed(&loan, &t);
        let price = price(&env, &cfg, &asset).unwrap_or(0);
        let room = value(loan.collateral, price) * terms.max_loan as i128 / BPS - debt;
        let can_borrow = (room.max(0) * BPS / (BPS + cfg.borrow_fee as i128)).min(t.cash);
        let close_price = if debt == 0 || loan.collateral == 0 {
            0
        } else {
            up(debt * BPS / terms.limit as i128 * UNIT, loan.collateral)
        };
        Position { collateral: loan.collateral, debt, price, can_borrow, close_price, due: loan.due }
    }

    pub fn settings(env: Env) -> (Config, Vec<Collateral>) {
        (config(&env), env.storage().instance().get(&Key::Collaterals).unwrap())
    }
}

fn config(env: &Env) -> Config {
    env.storage().instance().get(&Key::Config).unwrap()
}

fn terms(env: &Env, asset: &Address) -> Collateral {
    let all: Vec<Collateral> = env.storage().instance().get(&Key::Collaterals).unwrap();
    all.iter()
        .find(|c| &c.asset == asset)
        .unwrap_or_else(|| panic_with_error!(env, Error::UnknownAsset))
}

fn overdue(env: &Env, loan: &Loan) -> bool {
    loan.due > 0 && env.ledger().timestamp() > loan.due + GRACE
}

fn check_amount(env: &Env, amount: i128) {
    if !(0..=MAX).contains(&amount) {
        panic_with_error!(env, Error::BadAmount);
    }
}

/// Division rounding up, for what is owed to the pool.
fn up(a: i128, b: i128) -> i128 {
    (a + b - 1) / b
}

fn debt_total(t: &Totals) -> i128 {
    up(t.scaled_debt * t.index, SCALE)
}

fn owed(loan: &Loan, t: &Totals) -> i128 {
    up(loan.scaled_debt * t.index, SCALE)
}

fn lenders(t: &Totals) -> i128 {
    (t.cash + debt_total(t) - t.reserves).max(0)
}

fn value(units: i128, price: i128) -> i128 {
    units * price / UNIT
}

/// Yearly borrowing rate for the share of the pool that is lent out.
fn rate(cfg: &Config, cash: i128, borrowed: i128) -> u32 {
    let used = if borrowed == 0 { 0 } else { borrowed * BPS / (cash + borrowed) };
    let kink = cfg.kink as i128;
    let extra = if used <= kink {
        cfg.slope as i128 * used / kink
    } else {
        cfg.slope as i128 + cfg.jump as i128 * (used - kink) / (BPS - kink)
    };
    cfg.base_rate + extra as u32
}

/// The totals with interest added up to now.
fn accrued(env: &Env, cfg: &Config) -> Totals {
    let mut t: Totals = env.storage().instance().get(&Key::Totals).unwrap();
    let now = env.ledger().timestamp();
    let elapsed = (now - t.time) as i128;
    t.time = now;
    if elapsed == 0 || t.scaled_debt == 0 {
        return t;
    }
    let before = debt_total(&t);
    let yearly = rate(cfg, t.cash, before) as i128;
    t.index += t.index * yearly * elapsed / (BPS * YEAR);
    t.reserves += (debt_total(&t) - before) * cfg.reserve_share as i128 / BPS;
    t
}

/// The asset's value with 7 decimals, if the feed has a recent one.
fn price(env: &Env, cfg: &Config, asset: &Address) -> Option<i128> {
    let feed = FeedClient::new(env, &cfg.feed);
    let data = feed.try_lastprice(&Asset::Stellar(asset.clone())).ok()?.ok()??;
    let decimals = feed.try_decimals().ok()?.ok()?;
    let now = env.ledger().timestamp();
    if data.timestamp > now || now - data.timestamp > cfg.price_max_age || data.price <= 0 {
        return None;
    }
    let price = if decimals >= 7 {
        data.price / 10i128.checked_pow(decimals - 7)?
    } else {
        data.price.checked_mul(10i128.pow(7 - decimals))?
    };
    (price > 0 && price <= MAX).then_some(price)
}

fn shares_of(env: &Env, who: &Address) -> i128 {
    env.storage().persistent().get(&Key::Shares(who.clone())).unwrap_or(0)
}

fn loan_of(env: &Env, who: &Address, asset: &Address) -> Loan {
    env.storage().persistent().get(&Key::Loan(who.clone(), asset.clone())).unwrap_or_default()
}

fn save_shares(env: &Env, who: &Address, shares: i128) {
    let key = Key::Shares(who.clone());
    env.storage().persistent().set(&key, &shares);
    env.storage().persistent().extend_ttl(&key, DAY * 30, DAY * 60);
}

fn save_loan(env: &Env, who: &Address, asset: &Address, loan: &Loan) {
    let key = Key::Loan(who.clone(), asset.clone());
    env.storage().persistent().set(&key, loan);
    // Long enough for the longest term and its grace.
    env.storage().persistent().extend_ttl(&key, DAY * 100, DAY * 120);
}

fn save_totals(env: &Env, t: &Totals) {
    env.storage().instance().set(&Key::Totals, t);
    env.storage().instance().extend_ttl(DAY * 30, DAY * 60);
}

fn pay(env: &Env, token: &Address, to: &Address, amount: i128) {
    TokenClient::new(env, token).transfer(&env.current_contract_address(), to, &amount);
}

/// Take `offered`, which the payer signed for, and return all but `due`.
fn take_up_to(env: &Env, token: &Address, from: &Address, offered: i128, due: i128) {
    TokenClient::new(env, token).transfer(from, &env.current_contract_address(), &offered);
    if offered > due {
        pay(env, token, from, offered - due);
    }
}

fn moved(env: &Env, who: &Address, what: &str, amount: i128) {
    Moved { who: who.clone(), what: Symbol::new(env, what), amount }.publish(env);
}
