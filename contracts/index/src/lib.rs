//! An index fund that is fully backed by the tokens inside it.
//!
//! One share stands for a fixed amount of each component. Anyone can hand in the components
//! and receive shares (`create`), or hand back shares and receive the components (`redeem`).
//! There is no owner: the mix cannot be changed, and no one can take the components out
//! except by burning shares.
#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractimpl, contracttype, panic_with_error,
    token::{StellarAssetClient, TokenClient},
    Address, Env, Vec,
};

/// One share, and one unit of a component.
const UNIT: i128 = 10_000_000;
const MAX_PARTS: u32 = 10;
const DAY: u32 = 17_280;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    BadAmount = 2001,
    BadParts = 2002,
    NoPrice = 2003,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Part {
    pub token: Address,
    /// How much of the token one share stands for, with 7 decimals.
    pub per_share: i128,
}

/// The price feed, in the SEP-40 shape used by Stellar oracles.
#[contracttype]
#[derive(Clone)]
pub enum Asset {
    Stellar(Address),
    Other(soroban_sdk::Symbol),
}

#[contracttype]
#[derive(Clone)]
pub struct PriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[contractclient(name = "FeedClient")]
pub trait Feed {
    fn lastprice(env: Env, asset: Asset) -> Option<PriceData>;
}

#[contracttype]
enum Key {
    Share,
    Parts,
    Feed,
}

#[contract]
pub struct IndexFund;

#[contractimpl]
impl IndexFund {
    /// `share` is a token this contract administers, so only it can issue shares.
    pub fn __constructor(env: Env, share: Address, parts: Vec<Part>, feed: Address) {
        if parts.is_empty() || parts.len() > MAX_PARTS {
            panic_with_error!(&env, Error::BadParts);
        }
        for (i, part) in parts.iter().enumerate() {
            let repeated = parts
                .iter()
                .skip(i + 1)
                .any(|other| other.token == part.token);
            if part.per_share <= 0 || part.token == share || repeated {
                panic_with_error!(&env, Error::BadParts);
            }
        }
        env.storage().instance().set(&Key::Share, &share);
        env.storage().instance().set(&Key::Parts, &parts);
        env.storage().instance().set(&Key::Feed, &feed);
    }

    /// Hand in the components and receive `shares`.
    pub fn create(env: Env, who: Address, shares: i128) {
        who.require_auth();
        check(&env, shares);
        let fund = env.current_contract_address();
        for part in Self::parts(env.clone()) {
            // Rounded up, so the fund is never short.
            let amount = (times(&env, part.per_share, shares) + UNIT - 1) / UNIT;
            TokenClient::new(&env, &part.token).transfer(&who, &fund, &amount);
        }
        StellarAssetClient::new(&env, &Self::share(env.clone())).mint(&who, &shares);
        keep(&env);
    }

    /// Hand back `shares` and receive the components.
    pub fn redeem(env: Env, who: Address, shares: i128) {
        who.require_auth();
        check(&env, shares);
        TokenClient::new(&env, &Self::share(env.clone())).burn(&who, &shares);
        let fund = env.current_contract_address();
        for part in Self::parts(env.clone()) {
            let amount = times(&env, part.per_share, shares) / UNIT;
            if amount > 0 {
                TokenClient::new(&env, &part.token).transfer(&fund, &who, &amount);
            }
        }
        keep(&env);
    }

    /// What one share is worth: each component's amount times its price.
    pub fn value(env: Env) -> i128 {
        let feed: Address = env.storage().instance().get(&Key::Feed).unwrap();
        let feed = FeedClient::new(&env, &feed);
        let mut total: i128 = 0;
        for part in Self::parts(env.clone()) {
            let price = match feed.lastprice(&Asset::Stellar(part.token)) {
                Some(data) if data.price > 0 => data.price,
                _ => panic_with_error!(&env, Error::NoPrice),
            };
            total += times(&env, part.per_share, price) / UNIT;
        }
        total
    }

    pub fn parts(env: Env) -> Vec<Part> {
        env.storage().instance().get(&Key::Parts).unwrap()
    }

    pub fn share(env: Env) -> Address {
        env.storage().instance().get(&Key::Share).unwrap()
    }
}

fn check(env: &Env, shares: i128) {
    if shares <= 0 {
        panic_with_error!(env, Error::BadAmount);
    }
}

fn times(env: &Env, a: i128, b: i128) -> i128 {
    a.checked_mul(b)
        .unwrap_or_else(|| panic_with_error!(env, Error::BadAmount))
}

fn keep(env: &Env) {
    env.storage().instance().extend_ttl(DAY * 30, DAY * 60);
}

#[cfg(test)]
mod test;
