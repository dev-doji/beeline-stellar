//! STAND-IN. Publishes a made-up fund value through the SEP-40 interface, the way a real
//! fund's price feed would. One publisher is trusted completely.
//!
//! By default the value grows steadily by itself, like a money market fund earning income,
//! so the demo keeps working when nobody is publishing. `publish` replaces that with a
//! fixed value and timestamp, which is how the demo shows a stale or wrong value.
#![no_std]

use soroban_sdk::{contract, contractimpl, contracttype, Address, Env, Symbol};

const YEAR: i128 = 365 * 24 * 60 * 60;
const KEEP: u32 = 17_280 * 60;

#[contracttype]
#[derive(Clone)]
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

#[contracttype]
#[derive(Clone)]
enum Source {
    Fixed(PriceData),
    /// Starting value, and growth in basis points a year.
    Growing(PriceData, u32),
}

#[contracttype]
enum Key {
    Publisher,
    Source(Asset),
}

#[contract]
pub struct TestNav;

#[contractimpl]
impl TestNav {
    pub fn __constructor(env: Env, publisher: Address) {
        env.storage().instance().set(&Key::Publisher, &publisher);
    }

    /// Fix the value. `price` has 7 decimals.
    pub fn publish(env: Env, asset: Asset, price: i128, timestamp: u64) {
        set(&env, asset, Source::Fixed(PriceData { price, timestamp }));
    }

    /// Start from `price` now and grow by `bps_a_year`, always up to date.
    pub fn grow(env: Env, asset: Asset, price: i128, bps_a_year: u32) {
        let start = PriceData { price, timestamp: env.ledger().timestamp() };
        set(&env, asset, Source::Growing(start, bps_a_year));
    }

    pub fn lastprice(env: Env, asset: Asset) -> Option<PriceData> {
        let source: Source = env.storage().instance().get(&Key::Source(asset))?;
        Some(match source {
            Source::Fixed(data) => data,
            Source::Growing(start, bps) => {
                let now = env.ledger().timestamp();
                let age = (now - start.timestamp) as i128;
                let growth = start.price * bps as i128 * age / (10_000 * YEAR);
                PriceData { price: start.price + growth, timestamp: now }
            }
        })
    }

    pub fn decimals(_env: Env) -> u32 {
        7
    }
}

fn set(env: &Env, asset: Asset, source: Source) {
    let publisher: Address = env.storage().instance().get(&Key::Publisher).unwrap();
    publisher.require_auth();
    env.storage().instance().set(&Key::Source(asset), &source);
    env.storage().instance().extend_ttl(KEEP / 2, KEEP);
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::{Address as _, Ledger as _};

    #[test]
    fn grows_by_itself_until_a_value_is_published() {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(1_000);
        let feed = TestNavClient::new(&env, &env.register(TestNav, (Address::generate(&env),)));
        let asset = Asset::Stellar(Address::generate(&env));
        assert_eq!(feed.lastprice(&asset), None);

        feed.grow(&asset, &10_000_000, &500);
        env.ledger().set_timestamp(1_000 + YEAR as u64);
        let grown = PriceData { price: 10_500_000, timestamp: 1_000 + YEAR as u64 };
        assert_eq!(feed.lastprice(&asset), Some(grown));

        feed.publish(&asset, &7, &3);
        assert_eq!(feed.lastprice(&asset), Some(PriceData { price: 7, timestamp: 3 }));

        env.set_auths(&[]);
        assert!(feed.try_publish(&asset, &8, &4).is_err());
        assert!(feed.try_grow(&asset, &8, &4).is_err());
    }
}
