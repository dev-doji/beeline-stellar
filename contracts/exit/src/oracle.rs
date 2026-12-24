//! The price checks. The fund is valued from its own published value, never from a trade.

use soroban_sdk::{contractclient, contracttype, Address, Env, Symbol};

use crate::clearing::{BPS, MAX_NAV, MIN_NAV};
use crate::types::{Config, Error};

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

/// The two SEP-40 functions we use.
#[contractclient(name = "FeedClient")]
pub trait Feed {
    fn lastprice(env: Env, asset: Asset) -> Option<PriceData>;
    fn decimals(env: Env) -> u32;
}

/// Run every check and return the fund value with 7 decimals.
pub fn checked_nav(env: &Env, cfg: &Config, last_nav: i128) -> Result<i128, Error> {
    let nav = nav(env, cfg, last_nav)?;
    check_usdc(env, cfg)?;
    Ok(nav)
}

fn nav(env: &Env, cfg: &Config, last_nav: i128) -> Result<i128, Error> {
    let (data, decimals) =
        read(env, &cfg.nav_feed, &Asset::Stellar(cfg.fund.clone())).ok_or(Error::NavMissing)?;
    let now = env.ledger().timestamp();
    if data.timestamp > now {
        return Err(Error::NavFromFuture);
    }
    if now - data.timestamp > cfg.nav_max_age {
        return Err(Error::NavStale);
    }
    let nav = to_7_decimals(data.price, decimals).ok_or(Error::NavInvalid)?;
    if !(MIN_NAV..=MAX_NAV).contains(&nav) {
        return Err(Error::NavInvalid);
    }
    if (nav - last_nav).abs() * BPS > last_nav * cfg.nav_max_move_bps as i128 {
        return Err(Error::NavJumped);
    }
    Ok(nav)
}

fn check_usdc(env: &Env, cfg: &Config) -> Result<(), Error> {
    let (data, decimals) = read(env, &cfg.usdc_feed, &cfg.usdc_asset).ok_or(Error::UsdcMissing)?;
    let now = env.ledger().timestamp();
    // A timestamp ahead of the ledger is as unusable as an old one.
    if data.timestamp > now || now - data.timestamp > cfg.usdc_max_age {
        return Err(Error::UsdcStale);
    }
    let dollar = 10i128.checked_pow(decimals).ok_or(Error::UsdcOffPeg)?;
    let gap = data.price.checked_sub(dollar).and_then(i128::checked_abs);
    match gap.and_then(|g| g.checked_mul(BPS)) {
        Some(g) if g / dollar <= cfg.usdc_max_gap_bps as i128 && data.price > 0 => Ok(()),
        _ => Err(Error::UsdcOffPeg),
    }
}

/// `None` if the feed has no price, fails, or is not there at all.
fn read(env: &Env, feed: &Address, asset: &Asset) -> Option<(PriceData, u32)> {
    let feed = FeedClient::new(env, feed);
    let data = feed.try_lastprice(asset).ok()?.ok()??;
    let decimals = feed.try_decimals().ok()?.ok()?;
    Some((data, decimals))
}

fn to_7_decimals(price: i128, decimals: u32) -> Option<i128> {
    if decimals >= 7 {
        Some(price / 10i128.checked_pow(decimals - 7)?)
    } else {
        price.checked_mul(10i128.pow(7 - decimals))
    }
}
