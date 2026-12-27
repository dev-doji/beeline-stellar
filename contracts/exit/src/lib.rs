//! Beeline: a daily market where holders of a tokenized fund sell for USDC and every
//! accepted seller gets the same price and the same sold share. See docs/earlier/SPEC.md.
//!
//! Testnet prototype. Not audited.
#![no_std]

pub mod clearing;
pub mod oracle;
mod storage;
#[cfg(test)]
mod test;
pub mod types;

use soroban_sdk::{
    contract, contractimpl,
    token::{StellarAssetClient, TokenClient},
    Address, Env,
};

use clearing::{MAX_NAV, MAX_TOTAL, MIN_NAV, STEPS, UNIT};
use types::{
    Collected, Config, Error, Order, Ordered, Preview, Receipt, Round, RoundSettled, RoundCancelled,
    SellCancelled, Side, Status,
};

#[contract]
pub struct Exit;

#[contractimpl]
impl Exit {
    /// `starting_nav` is the fund value the first round is compared with, 7 decimals.
    pub fn __constructor(env: Env, config: Config, starting_nav: i128) -> Result<(), Error> {
        let seven = |token: &Address| TokenClient::new(&env, token).decimals() == 7;
        if config.round_secs == 0
            || config.min_order <= 0
            || !(MIN_NAV..=MAX_NAV).contains(&starting_nav)
            || config.fund == config.usdc
            || !seven(&config.fund)
            || !seven(&config.usdc)
        {
            return Err(Error::BadSettings);
        }
        storage::init(&env, &config, starting_nav);
        Ok(())
    }

    /// Offer fund tokens. `max_step` is the largest discount accepted, in steps of 0.05%.
    /// A second call in the same round adds to the order and must use the same step.
    pub fn sell(env: Env, from: Address, units: i128, max_step: u32) -> Result<(), Error> {
        from.require_auth();
        if units <= 0 {
            return Err(Error::BadAmount);
        }
        if units > MAX_TOTAL {
            return Err(Error::TooLarge);
        }
        let cfg = storage::config(&env);
        if units * storage::last_nav(&env) / UNIT < cfg.min_order {
            return Err(Error::TooSmall);
        }
        add_order(&env, &cfg, &from, Side::Sell, units, max_step)?;
        TokenClient::new(&env, &cfg.fund).transfer(&from, env.current_contract_address(), &units);
        Ok(())
    }

    /// Offer USDC. `min_step` is the discount wanted; the buyer pays exactly that.
    /// Buy orders cannot be cancelled, so a large bid cannot be shown and then pulled.
    pub fn buy(env: Env, from: Address, cash: i128, min_step: u32) -> Result<(), Error> {
        from.require_auth();
        if cash <= 0 {
            return Err(Error::BadAmount);
        }
        if cash > MAX_TOTAL {
            return Err(Error::TooLarge);
        }
        let cfg = storage::config(&env);
        if cash < cfg.min_order {
            return Err(Error::TooSmall);
        }
        // The fund is a Stellar asset that needs approval. No trustline also means no.
        let approved = StellarAssetClient::new(&env, &cfg.fund).try_authorized(&from);
        if !matches!(approved, Ok(Ok(true))) {
            return Err(Error::NotApproved);
        }
        add_order(&env, &cfg, &from, Side::Buy, cash, min_step)?;
        TokenClient::new(&env, &cfg.usdc).transfer(&from, env.current_contract_address(), &cash);
        Ok(())
    }

    /// Take a sell order back while the round is still open.
    pub fn cancel_sell(env: Env, from: Address) -> Result<(), Error> {
        from.require_auth();
        let n = storage::current(&env);
        let mut round = storage::round(&env, n)?;
        if env.ledger().timestamp() >= round.closes {
            return Err(Error::RoundClosed);
        }
        let order = storage::order(&env, n, &from, Side::Sell).ok_or(Error::NoOrder)?;
        let total = round.sells.get_unchecked(order.step);
        round.sells.set(order.step, total - order.amount);
        storage::set_round(&env, n, &round);
        storage::remove_order(&env, n, &from, Side::Sell);
        let cfg = storage::config(&env);
        TokenClient::new(&env, &cfg.fund).transfer(
            &env.current_contract_address(),
            &from,
            &order.amount,
        );
        SellCancelled { round: n, owner: from, amount: order.amount }.publish(&env);
        Ok(())
    }

    /// Check the prices and match the closed round. Anyone may call it. If a price check
    /// fails nothing changes, and it can be tried again.
    pub fn settle(env: Env) -> Result<u32, Error> {
        let n = storage::current(&env);
        let mut round = storage::round(&env, n)?;
        if env.ledger().timestamp() < round.closes {
            return Err(Error::RoundStillOpen);
        }
        let cfg = storage::config(&env);
        let nav = oracle::checked_nav(&env, &cfg, storage::last_nav(&env))?;
        round.outcome = matched(&round, nav);
        round.status = Status::Settled;
        storage::set_round(&env, n, &round);
        storage::set_last_nav(&env, nav);
        storage::open_round(&env, n + 1, next_close(&env, &cfg, round.closes));
        let (units, cash) = (round.outcome.units, round.outcome.cash);
        RoundSettled { round: n, nav, units, cash }.publish(&env);
        Ok(n)
    }

    /// Cancel a round that could not be settled in time, so everyone can take back what
    /// they put in. Reads no prices. Anyone may call it.
    pub fn cancel_round(env: Env) -> Result<u32, Error> {
        let n = storage::current(&env);
        let mut round = storage::round(&env, n)?;
        let cfg = storage::config(&env);
        if env.ledger().timestamp() < round.closes + cfg.void_wait_secs {
            return Err(Error::TooEarlyToCancel);
        }
        round.status = Status::Void;
        storage::set_round(&env, n, &round);
        storage::open_round(&env, n + 1, next_close(&env, &cfg, round.closes));
        RoundCancelled { round: n }.publish(&env);
        Ok(n)
    }

    /// Pay out one order from a finished round. Anyone may call it; only the owner is paid.
    pub fn collect(env: Env, round: u32, owner: Address, side: Side) -> Result<Receipt, Error> {
        let mut order = storage::order(&env, round, &owner, side).ok_or(Error::NoOrder)?;
        if order.collected {
            return Err(Error::AlreadyCollected);
        }
        let receipt = payout(&storage::round(&env, round)?, &order, side)?;
        order.collected = true;
        storage::set_order(&env, round, &owner, side, &order);

        let cfg = storage::config(&env);
        let us = env.current_contract_address();
        if receipt.tokens > 0 {
            TokenClient::new(&env, &cfg.fund).transfer(&us, &owner, &receipt.tokens);
        }
        if receipt.usdc > 0 {
            TokenClient::new(&env, &cfg.usdc).transfer(&us, &owner, &receipt.usdc);
        }
        let Receipt { tokens, usdc } = receipt;
        Collected { round, owner, side, tokens, usdc }.publish(&env);
        Ok(receipt)
    }

    pub fn config(env: Env) -> Config {
        storage::config(&env)
    }

    pub fn current(env: Env) -> u32 {
        storage::current(&env)
    }

    pub fn last_nav(env: Env) -> i128 {
        storage::last_nav(&env)
    }

    pub fn round(env: Env, n: u32) -> Result<Round, Error> {
        storage::round(&env, n)
    }

    pub fn order(env: Env, round: u32, owner: Address, side: Side) -> Option<Order> {
        storage::order(&env, round, &owner, side)
    }

    /// What an order in a finished round pays, whether or not it has been collected.
    pub fn receipt(env: Env, round: u32, owner: Address, side: Side) -> Result<Receipt, Error> {
        let order = storage::order(&env, round, &owner, side).ok_or(Error::NoOrder)?;
        payout(&storage::round(&env, round)?, &order, side)
    }

    /// The current round matched as it stands. Uses the last settled fund value if a price
    /// check fails, and says which one.
    pub fn preview(env: Env) -> Result<Preview, Error> {
        let round = storage::round(&env, storage::current(&env))?;
        let last = storage::last_nav(&env);
        let (nav, problem) = match oracle::checked_nav(&env, &storage::config(&env), last) {
            Ok(nav) => (nav, 0),
            Err(e) => (last, e as u32),
        };
        Ok(Preview { problem, outcome: matched(&round, nav) })
    }
}

/// Record an order in the current round. The caller moves the money.
fn add_order(
    env: &Env,
    cfg: &Config,
    from: &Address,
    side: Side,
    amount: i128,
    step: u32,
) -> Result<(), Error> {
    if step as usize >= STEPS {
        return Err(Error::BadStep);
    }
    let n = storage::current(env);
    let mut round = storage::round(env, n)?;
    let now = env.ledger().timestamp();
    if now >= round.closes {
        // Nothing to settle in an empty round, so the next order simply restarts it.
        let empty = round.sells.iter().chain(round.buys.iter()).all(|total| total == 0);
        if !empty {
            return Err(Error::RoundClosed);
        }
        round.opens = now;
        round.closes = next_close(env, cfg, round.closes);
    }
    let mut order = storage::order(env, n, from, side)
        .unwrap_or(Order { amount: 0, step, collected: false });
    if order.step != step {
        return Err(Error::StepMismatch);
    }
    let totals = match side {
        Side::Sell => &mut round.sells,
        Side::Buy => &mut round.buys,
    };
    let total = totals.get_unchecked(step) + amount;
    if total > MAX_TOTAL {
        return Err(Error::TooLarge);
    }
    totals.set(step, total);
    order.amount += amount;
    storage::set_round(env, n, &round);
    storage::set_order(env, n, from, side, &order);
    Ordered { round: n, owner: from.clone(), side, amount, step }.publish(env);
    Ok(())
}

/// Rounds keep closing at the same time of day. If less than half a round is left before
/// the next closing time, use the one after it.
fn next_close(env: &Env, cfg: &Config, last_close: u64) -> u64 {
    let now = env.ledger().timestamp();
    let late = now.saturating_sub(last_close);
    let next = last_close + cfg.round_secs * (late / cfg.round_secs + 1);
    if next - now < cfg.round_secs / 2 {
        next + cfg.round_secs
    } else {
        next
    }
}

fn matched(round: &Round, nav: i128) -> types::Outcome {
    let (sells, buys) = (storage::to_totals(&round.sells), storage::to_totals(&round.buys));
    clearing::clear(&sells, &buys, nav)
}

fn payout(round: &Round, order: &Order, side: Side) -> Result<Receipt, Error> {
    let (tokens, usdc) = match (round.status, side) {
        (Status::Open, _) => return Err(Error::RoundStillOpen),
        (Status::Void, Side::Sell) => (order.amount, 0),
        (Status::Void, Side::Buy) => (0, order.amount),
        (Status::Settled, Side::Sell) => {
            let (cash, back) = clearing::seller_payout(&round.outcome, order.amount, order.step);
            (back, cash)
        }
        (Status::Settled, Side::Buy) => {
            clearing::buyer_payout(&round.outcome, order.amount, order.step)
        }
    };
    Ok(Receipt { tokens, usdc })
}
