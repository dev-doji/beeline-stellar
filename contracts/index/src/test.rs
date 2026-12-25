extern crate std;

use super::*;
use soroban_sdk::{testutils::Address as _, vec};

#[contract]
struct Prices;

#[contractimpl]
impl Prices {
    pub fn set(env: Env, token: Address, price: i128) {
        env.storage().instance().set(&token, &price);
    }

    pub fn lastprice(env: Env, asset: Asset) -> Option<PriceData> {
        let Asset::Stellar(token) = asset else {
            return None;
        };
        let price = env.storage().instance().get(&token)?;
        Some(PriceData {
            price,
            timestamp: 0,
        })
    }
}

struct Setup {
    env: Env,
    fund: IndexFundClient<'static>,
    share: TokenClient<'static>,
    parts: std::vec::Vec<TokenClient<'static>>,
    feed: PricesClient<'static>,
    who: Address,
}

/// Two components: 2 of the first and 0.5 of the second make one share.
fn setup() -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    let issuer = Address::generate(&env);
    let who = Address::generate(&env);
    let feed = PricesClient::new(&env, &env.register(Prices, ()));
    let tokens: std::vec::Vec<Address> = (0..2)
        .map(|_| {
            env.register_stellar_asset_contract_v2(issuer.clone())
                .address()
        })
        .collect();
    for token in &tokens {
        StellarAssetClient::new(&env, token).mint(&who, &(100 * UNIT));
    }
    let share = env
        .register_stellar_asset_contract_v2(Address::generate(&env))
        .address();
    let parts = vec![
        &env,
        Part {
            token: tokens[0].clone(),
            per_share: 2 * UNIT,
        },
        Part {
            token: tokens[1].clone(),
            per_share: UNIT / 2,
        },
    ];
    let id = env.register(IndexFund, (share.clone(), parts, feed.address.clone()));
    StellarAssetClient::new(&env, &share).set_admin(&id);
    Setup {
        fund: IndexFundClient::new(&env, &id),
        share: TokenClient::new(&env, &share),
        parts: tokens.iter().map(|t| TokenClient::new(&env, t)).collect(),
        feed,
        who,
        env,
    }
}

#[test]
fn create_takes_the_components_and_issues_shares() {
    let s = setup();
    s.fund.create(&s.who, &(10 * UNIT));
    assert_eq!(s.share.balance(&s.who), 10 * UNIT);
    assert_eq!(s.parts[0].balance(&s.who), 80 * UNIT);
    assert_eq!(s.parts[1].balance(&s.who), 95 * UNIT);
    assert_eq!(s.parts[0].balance(&s.fund.address), 20 * UNIT);
    assert_eq!(s.parts[1].balance(&s.fund.address), 5 * UNIT);
}

#[test]
fn redeem_returns_the_components() {
    let s = setup();
    s.fund.create(&s.who, &(10 * UNIT));
    s.fund.redeem(&s.who, &(4 * UNIT));
    assert_eq!(s.share.balance(&s.who), 6 * UNIT);
    assert_eq!(s.parts[0].balance(&s.who), 88 * UNIT);
    assert_eq!(s.parts[1].balance(&s.fund.address), 3 * UNIT);
}

#[test]
fn rounding_never_leaves_the_fund_short() {
    let s = setup();
    // Three of the smallest share: half a unit of the second component rounds up going in
    // and down coming out.
    s.fund.create(&s.who, &3);
    assert_eq!(s.parts[1].balance(&s.fund.address), 2);
    s.fund.redeem(&s.who, &3);
    assert_eq!(s.parts[1].balance(&s.fund.address), 1);
    assert_eq!(s.share.balance(&s.who), 0);
}

#[test]
fn value_is_the_sum_of_the_parts() {
    let s = setup();
    s.feed.set(&s.parts[0].address, &(10 * UNIT));
    s.feed.set(&s.parts[1].address, &(40 * UNIT));
    assert_eq!(s.fund.value(), 40 * UNIT);
}

#[test]
fn value_needs_every_price() {
    let s = setup();
    s.feed.set(&s.parts[0].address, &(10 * UNIT));
    assert_eq!(s.fund.try_value(), Err(Ok(Error::NoPrice.into())));
}

#[test]
fn refuses_nothing_or_more_than_is_held() {
    let s = setup();
    assert_eq!(
        s.fund.try_create(&s.who, &0),
        Err(Ok(Error::BadAmount.into()))
    );
    assert_eq!(
        s.fund.try_redeem(&s.who, &-1),
        Err(Ok(Error::BadAmount.into()))
    );
    assert!(s.fund.try_create(&s.who, &(60 * UNIT)).is_err());
    assert_eq!(
        s.parts[0].balance(&s.who),
        100 * UNIT,
        "a failed create moves nothing"
    );
    assert!(s.fund.try_redeem(&s.who, &UNIT).is_err());
}

#[test]
fn needs_the_holders_signature() {
    let s = setup();
    s.fund.create(&s.who, &UNIT);
    s.env.set_auths(&[]);
    assert!(s.fund.try_create(&s.who, &UNIT).is_err());
    assert!(s.fund.try_redeem(&s.who, &UNIT).is_err());
}

#[test]
#[should_panic]
fn refuses_a_component_listed_twice() {
    let env = Env::default();
    let token = Address::generate(&env);
    let part = Part {
        token,
        per_share: UNIT,
    };
    let parts = vec![&env, part.clone(), part];
    env.register(
        IndexFund,
        (Address::generate(&env), parts, Address::generate(&env)),
    );
}
