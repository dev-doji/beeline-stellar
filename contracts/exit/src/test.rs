extern crate std;

use soroban_sdk::{
    testutils::{Address as _, IssuerFlags, Ledger as _},
    token::{StellarAssetClient, TokenClient},
    Address, Env, IntoVal, Symbol,
};
use std::{vec, vec::Vec};
use test_nav::{Asset as FeedAsset, TestNav, TestNavClient};

use crate::clearing::{self, STEPS, UNIT};
use crate::oracle::Asset;
use crate::types::{Config, Error, Outcome, Side, Status};
use crate::{Exit, ExitClient};

const START: u64 = 1_800_000_000;
const ROUND: u64 = 300;
const NAV: i128 = 10_500_000; // $1.05
const LOTS: i128 = 1_000_000_000 * UNIT;

struct World {
    env: Env,
    exit: ExitClient<'static>,
    fund: TokenClient<'static>,
    usdc: TokenClient<'static>,
    nav_feed: TestNavClient<'static>,
    usdc_feed: TestNavClient<'static>,
    cfg: Config,
}

impl World {
    fn new() -> Self {
        Self::with(|_, _| {})
    }

    fn with(change: impl Fn(&Env, &mut Config)) -> Self {
        let env = Env::default();
        env.mock_all_auths();
        env.ledger().set_timestamp(START);
        let admin = Address::generate(&env);
        // The fund is a Stellar asset that only approved accounts may hold.
        let asset = env.register_stellar_asset_contract_v2(admin.clone());
        asset.issuer().set_flag(IssuerFlags::RequiredFlag);
        asset.issuer().set_flag(IssuerFlags::RevocableFlag);
        let fund = TokenClient::new(&env, &asset.address());
        let usdc = env.register_stellar_asset_contract_v2(admin.clone()).address();
        let nav_feed = TestNavClient::new(&env, &env.register(TestNav, (&admin,)));
        let usdc_feed = TestNavClient::new(&env, &env.register(TestNav, (&admin,)));
        let mut cfg = Config {
            fund: fund.address.clone(),
            usdc: usdc.clone(),
            nav_feed: nav_feed.address.clone(),
            usdc_feed: usdc_feed.address.clone(),
            usdc_asset: Asset::Other(Symbol::new(&env, "USDC")),
            round_secs: ROUND,
            void_wait_secs: ROUND,
            nav_max_age: 3_600,
            nav_max_move_bps: 100,
            usdc_max_age: 900,
            usdc_max_gap_bps: 100,
            min_order: UNIT,
        };
        change(&env, &mut cfg);
        let exit = ExitClient::new(&env, &env.register(Exit, (cfg.clone(), NAV)));
        StellarAssetClient::new(&env, &fund.address).set_authorized(&exit.address, &true);
        let usdc = TokenClient::new(&env, &usdc);
        let world = World { exit, fund, usdc, nav_feed, usdc_feed, cfg, env };
        world.publish(NAV, UNIT);
        world
    }

    fn now(&self) -> u64 {
        self.env.ledger().timestamp()
    }

    fn pass(&self, secs: u64) {
        self.env.ledger().set_timestamp(self.now() + secs);
    }

    fn publish(&self, nav: i128, dollar: i128) {
        self.publish_nav(nav, self.now());
        self.publish_usdc(dollar, self.now());
    }

    fn publish_nav(&self, nav: i128, at: u64) {
        self.nav_feed.publish(&FeedAsset::Stellar(self.fund.address.clone()), &nav, &at);
    }

    fn publish_usdc(&self, dollar: i128, at: u64) {
        let asset = FeedAsset::Other(Symbol::new(&self.env, "USDC"));
        self.usdc_feed.publish(&asset, &dollar, &at);
    }

    /// An approved user with plenty of both tokens.
    fn user(&self) -> Address {
        let user = Address::generate(&self.env);
        self.approve(&user, true);
        self.issue(&user, LOTS);
        StellarAssetClient::new(&self.env, &self.usdc.address).mint(&user, &LOTS);
        user
    }

    fn approve(&self, who: &Address, approved: bool) {
        StellarAssetClient::new(&self.env, &self.fund.address).set_authorized(who, &approved);
    }

    fn issue(&self, to: &Address, amount: i128) {
        StellarAssetClient::new(&self.env, &self.fund.address).mint(to, &amount);
    }

    fn held(&self) -> (i128, i128) {
        (self.fund.balance(&self.exit.address), self.usdc.balance(&self.exit.address))
    }

    /// Close the current round with fresh prices and settle it.
    fn settle(&self) -> u32 {
        self.pass(ROUND);
        self.publish(NAV, UNIT);
        self.exit.settle()
    }
}

// ---------------------------------------------------------------- a normal round

#[test]
fn worked_example_from_the_prd() {
    let w = World::new();
    let (ada, bola, one, two) = (w.user(), w.user(), w.user(), w.user());
    w.exit.sell(&ada, &(60_000 * UNIT), &20);
    w.exit.sell(&bola, &(40_000 * UNIT), &10);
    w.exit.buy(&one, &(42_000 * UNIT), &4);
    w.exit.buy(&two, &(31_500 * UNIT), &12);
    assert_eq!(w.held(), (100_000 * UNIT, 73_500 * UNIT));

    let n = w.settle();
    let round = w.exit.round(&n);
    assert_eq!(round.status, Status::Settled);
    assert_eq!(round.outcome.units, 702_612_468_397);
    assert_eq!(round.outcome.cash, 73_500 * UNIT);

    let a = w.exit.collect(&n, &ada, &Side::Sell);
    let b = w.exit.collect(&n, &bola, &Side::Sell);
    assert_eq!((a.usdc, b.usdc), (44_100 * UNIT, 29_400 * UNIT));
    // Both sold 70.26% of what they offered.
    assert_eq!((60_000 * UNIT - a.tokens) / 6, (40_000 * UNIT - b.tokens) / 4);
    assert_eq!(w.usdc.balance(&ada), LOTS + 44_100 * UNIT);

    // Each buyer paid exactly the discount they asked for.
    let first = w.exit.collect(&n, &one, &Side::Buy);
    let second = w.exit.collect(&n, &two, &Side::Buy);
    assert_eq!(first.tokens, 42_000 * UNIT * UNIT / clearing::price(NAV, 4));
    assert_eq!(second.tokens, 31_500 * UNIT * UNIT / clearing::price(NAV, 12));
    assert_eq!((first.usdc, second.usdc), (0, 0));

    let (tokens, usdc) = w.held();
    assert!((0..4).contains(&tokens) && (0..4).contains(&usdc), "only dust is left");
}

#[test]
fn short_cash_is_shared_and_order_of_arrival_is_irrelevant() {
    let mut results = vec![];
    for ada_first in [true, false] {
        let w = World::new();
        let (ada, bola, buyer) = (w.user(), w.user(), w.user());
        if ada_first {
            w.exit.sell(&ada, &(60_000 * UNIT), &20);
            w.exit.sell(&bola, &(40_000 * UNIT), &10);
        } else {
            w.exit.sell(&bola, &(40_000 * UNIT), &10);
            w.exit.sell(&ada, &(60_000 * UNIT), &20);
        }
        w.exit.buy(&buyer, &(42_000 * UNIT), &4);
        let n = w.settle();
        let a = w.exit.collect(&n, &ada, &Side::Sell);
        let b = w.exit.collect(&n, &bola, &Side::Sell);
        results.push((a.usdc, a.tokens, b.usdc, b.tokens));
    }
    assert_eq!(results[0], results[1]);
    assert_eq!((results[0].0, results[0].2), (25_200 * UNIT, 16_800 * UNIT));
}

#[test]
fn a_seller_whose_limit_is_too_strict_gets_everything_back() {
    let w = World::new();
    let (strict, easy, buyer) = (w.user(), w.user(), w.user());
    w.exit.sell(&strict, &(100 * UNIT), &2);
    w.exit.sell(&easy, &(100 * UNIT), &40);
    w.exit.buy(&buyer, &(50 * UNIT), &30);
    let n = w.settle();
    let r = w.exit.collect(&n, &strict, &Side::Sell);
    assert_eq!((r.tokens, r.usdc), (100 * UNIT, 0));
    assert_eq!(w.exit.collect(&n, &easy, &Side::Sell).usdc, 50 * UNIT);
}

#[test]
fn unspent_cash_goes_back_to_buyers() {
    let w = World::new();
    let (seller, one, two, dear) = (w.user(), w.user(), w.user(), w.user());
    w.exit.sell(&seller, &(100 * UNIT), &40);
    w.exit.buy(&one, &(300 * UNIT), &0);
    w.exit.buy(&two, &(100 * UNIT), &0);
    w.exit.buy(&dear, &(100 * UNIT), &8);
    let n = w.settle();
    assert_eq!(w.exit.collect(&n, &seller, &Side::Sell).usdc, 105 * UNIT);
    let (a, b) = (w.exit.collect(&n, &one, &Side::Buy), w.exit.collect(&n, &two, &Side::Buy));
    assert_eq!((a.tokens, b.tokens), (75 * UNIT, 25 * UNIT));
    assert_eq!((a.usdc, b.usdc), (300 * UNIT - 787_500_000, 100 * UNIT - 262_500_000));
    assert_eq!(w.exit.collect(&n, &dear, &Side::Buy).usdc, 100 * UNIT);
    assert_eq!(w.held(), (0, 0));
}

#[test]
fn a_round_with_no_match_returns_everything() {
    let w = World::new();
    let (seller, buyer) = (w.user(), w.user());
    w.exit.sell(&seller, &(100 * UNIT), &2);
    w.exit.buy(&buyer, &(100 * UNIT), &20);
    let n = w.settle();
    assert_eq!(w.exit.round(&n).status, Status::Settled);
    assert_eq!(w.exit.collect(&n, &seller, &Side::Sell).tokens, 100 * UNIT);
    assert_eq!(w.exit.collect(&n, &buyer, &Side::Buy).usdc, 100 * UNIT);
    assert_eq!(w.held(), (0, 0));
}

#[test]
fn one_person_can_be_on_both_sides() {
    let w = World::new();
    let both = w.user();
    w.exit.sell(&both, &(100 * UNIT), &0);
    w.exit.buy(&both, &(105 * UNIT), &0);
    let n = w.settle();
    assert_eq!(w.exit.collect(&n, &both, &Side::Sell).usdc, 105 * UNIT);
    assert_eq!(w.exit.collect(&n, &both, &Side::Buy).tokens, 100 * UNIT);
}

// ---------------------------------------------------------------- placing orders

#[test]
fn orders_are_checked() {
    let w = World::new();
    let user = w.user();
    let sell = |units, step| w.exit.try_sell(&user, &units, &step).unwrap_err().unwrap();
    let buy = |cash, step| w.exit.try_buy(&user, &cash, &step).unwrap_err().unwrap();
    for bad in [0, -1, i128::MIN] {
        assert_eq!((sell(bad, 0), buy(bad, 0)), (Error::BadAmount, Error::BadAmount));
    }
    assert_eq!((sell(UNIT / 2, 0), buy(UNIT - 1, 0)), (Error::TooSmall, Error::TooSmall));
    let steps = STEPS as u32;
    assert_eq!((sell(UNIT, steps), buy(UNIT, steps)), (Error::BadStep, Error::BadStep));
    assert_eq!((sell(i128::MAX, 0), buy(i128::MAX, 0)), (Error::TooLarge, Error::TooLarge));
    assert_eq!(w.held(), (0, 0));
}

#[test]
fn a_step_total_has_a_ceiling() {
    let w = World::new();
    let user = w.user();
    w.issue(&user, 2 * clearing::MAX_TOTAL);
    w.exit.sell(&user, &clearing::MAX_TOTAL, &3);
    assert_eq!(w.exit.try_sell(&user, &UNIT, &3).unwrap_err().unwrap(), Error::TooLarge);
}

#[test]
fn adding_to_an_order_keeps_its_step() {
    let w = World::new();
    let user = w.user();
    w.exit.sell(&user, &(10 * UNIT), &6);
    w.exit.sell(&user, &(5 * UNIT), &6);
    assert_eq!(w.exit.order(&1, &user, &Side::Sell).unwrap().amount, 15 * UNIT);
    let other = w.exit.try_sell(&user, &(5 * UNIT), &7).unwrap_err().unwrap();
    assert_eq!(other, Error::StepMismatch);
}

#[test]
fn an_unapproved_buyer_is_refused_when_ordering() {
    let w = World::new();
    let user = w.user();
    w.approve(&user, false);
    let refused = w.exit.try_buy(&user, &(10 * UNIT), &0).unwrap_err().unwrap();
    assert_eq!(refused, Error::NotApproved);
    assert_eq!(w.held(), (0, 0));
}

#[test]
fn losing_approval_blocks_only_that_buyer_until_it_returns() {
    let w = World::new();
    let (seller, buyer) = (w.user(), w.user());
    w.exit.sell(&seller, &(100 * UNIT), &0);
    w.exit.buy(&buyer, &(105 * UNIT), &0);
    let n = w.settle();
    w.approve(&buyer, false);
    assert!(w.exit.try_collect(&n, &buyer, &Side::Buy).is_err());
    assert_eq!(w.exit.collect(&n, &seller, &Side::Sell).usdc, 105 * UNIT);
    w.approve(&buyer, true);
    assert_eq!(w.exit.collect(&n, &buyer, &Side::Buy).tokens, 100 * UNIT);
}

#[test]
fn a_sell_order_can_be_cancelled_while_open() {
    let w = World::new();
    let (user, other) = (w.user(), w.user());
    w.exit.sell(&user, &(10 * UNIT), &6);
    w.exit.sell(&other, &(7 * UNIT), &6);
    w.exit.cancel_sell(&user);
    assert_eq!(w.fund.balance(&user), LOTS);
    assert_eq!(w.exit.round(&1).sells.get(6), Some(7 * UNIT));
    assert_eq!(w.exit.try_cancel_sell(&user).unwrap_err().unwrap(), Error::NoOrder);
    // After cancelling, a different limit is fine.
    w.exit.sell(&user, &(10 * UNIT), &9);
    w.pass(ROUND);
    assert_eq!(w.exit.try_cancel_sell(&user).unwrap_err().unwrap(), Error::RoundClosed);
}

#[test]
fn moving_money_needs_the_owners_signature() {
    let w = World::new();
    let user = w.user();
    w.exit.sell(&user, &(10 * UNIT), &0);
    assert_eq!(w.env.auths()[0].0, user);
    w.exit.buy(&user, &(10 * UNIT), &0);
    assert_eq!(w.env.auths()[0].0, user);
    w.exit.cancel_sell(&user);
    assert_eq!(w.env.auths()[0].0, user);
    w.env.set_auths(&[]);
    assert!(w.exit.try_sell(&user, &(10 * UNIT), &0).is_err());
    assert!(w.exit.try_buy(&user, &(10 * UNIT), &0).is_err());
    assert!(w.exit.try_cancel_sell(&user).is_err());
}

// ---------------------------------------------------------------- timing

#[test]
fn a_closed_round_with_orders_takes_no_more() {
    let w = World::new();
    let user = w.user();
    w.exit.sell(&user, &(10 * UNIT), &0);
    assert_eq!(w.exit.try_settle().unwrap_err().unwrap(), Error::RoundStillOpen);
    w.pass(ROUND - 1);
    w.exit.sell(&user, &(10 * UNIT), &0);
    assert_eq!(w.exit.try_settle().unwrap_err().unwrap(), Error::RoundStillOpen);
    w.pass(1);
    let late = w.exit.try_sell(&user, &(10 * UNIT), &0).unwrap_err().unwrap();
    assert_eq!(late, Error::RoundClosed);
}

#[test]
fn an_empty_closed_round_restarts_with_the_next_order() {
    let w = World::new();
    let user = w.user();
    w.pass(10 * ROUND + 100);
    w.exit.sell(&user, &(10 * UNIT), &0);
    assert_eq!(w.exit.current(), 1);
    let round = w.exit.round(&1);
    assert_eq!((round.opens, round.closes), (w.now(), START + 11 * ROUND));
}

#[test]
fn rounds_keep_the_same_closing_time() {
    let w = World::new();
    w.pass(ROUND + 10);
    w.publish(NAV, UNIT);
    assert_eq!(w.exit.settle(), 1);
    assert_eq!(w.exit.round(&2).closes, START + 2 * ROUND);
    // Settled very late: less than half a round would be left, so skip to the next close.
    w.pass(ROUND + ROUND - 20);
    w.publish(NAV, UNIT);
    w.exit.settle();
    assert_eq!(w.now(), START + 3 * ROUND - 10);
    assert_eq!(w.exit.round(&3).closes, START + 4 * ROUND);
}

// ---------------------------------------------------------------- price checks

/// Set prices at closing time, expect `error`, then show that a retry with good prices works.
fn refuses(error: Error, set: impl Fn(&World)) {
    let w = World::new();
    let (seller, buyer) = (w.user(), w.user());
    w.exit.sell(&seller, &(100 * UNIT), &0);
    w.exit.buy(&buyer, &(105 * UNIT), &0);
    w.pass(ROUND);
    w.publish(NAV, UNIT);
    set(&w);
    assert_eq!(w.exit.preview().problem, error as u32);
    assert_eq!(w.exit.try_settle().unwrap_err().unwrap(), error);
    assert_eq!(w.exit.round(&1).status, Status::Open);
    assert_eq!((w.exit.current(), w.exit.last_nav()), (1, NAV));
    assert_eq!(w.held(), (100 * UNIT, 105 * UNIT));

    w.publish(NAV, UNIT);
    assert_eq!(w.exit.preview().problem, 0);
    w.exit.settle();
    assert_eq!(w.exit.collect(&1, &seller, &Side::Sell).usdc, 105 * UNIT);
}

#[test]
fn refuses_an_old_fund_value() {
    refuses(Error::NavStale, |w| w.publish_nav(NAV, w.now() - 3_601));
}

#[test]
fn refuses_a_fund_value_from_the_future() {
    refuses(Error::NavFromFuture, |w| w.publish_nav(NAV, w.now() + 1));
}

#[test]
fn refuses_a_zero_negative_or_absurd_fund_value() {
    for bad in [0, -NAV, 1, i128::MAX, i128::MIN] {
        refuses(Error::NavInvalid, |w| w.publish_nav(bad, w.now()));
    }
}

#[test]
fn refuses_a_jump_in_the_fund_value() {
    refuses(Error::NavJumped, |w| w.publish_nav(NAV + NAV / 100 + 1, w.now()));
    refuses(Error::NavJumped, |w| w.publish_nav(NAV - NAV / 100 - 1, w.now()));
    // The size of the February 2026 USTRY attack.
    refuses(Error::NavJumped, |w| w.publish_nav(NAV * 100, w.now()));
}

#[test]
fn refuses_an_old_usdc_price() {
    refuses(Error::UsdcStale, |w| w.publish_usdc(UNIT, w.now() - 901));
    refuses(Error::UsdcStale, |w| w.publish_usdc(UNIT, w.now() + 1));
}

#[test]
fn refuses_usdc_away_from_a_dollar() {
    for bad in [UNIT * 98 / 100, UNIT * 102 / 100, 0, -UNIT, i128::MAX, i128::MIN] {
        refuses(Error::UsdcOffPeg, |w| w.publish_usdc(bad, w.now()));
    }
}

#[test]
fn accepts_values_on_the_limits() {
    let w = World::new();
    w.pass(ROUND);
    w.publish_nav(NAV + NAV / 100, w.now());
    w.publish_usdc(UNIT * 99 / 100, w.now());
    w.exit.settle();
    assert_eq!(w.exit.last_nav(), NAV + NAV / 100);
}

#[test]
fn refuses_a_missing_price() {
    let w = World::with(|env, cfg| cfg.usdc_asset = Asset::Other(Symbol::new(env, "NOPE")));
    w.pass(ROUND);
    assert_eq!(w.exit.try_settle().unwrap_err().unwrap(), Error::UsdcMissing);
}

// ---------------------------------------------------------------- void

#[test]
fn a_stuck_round_is_refunded_with_the_oracles_gone() {
    // Neither feed address has a contract behind it.
    let w = World::with(|env, cfg| {
        cfg.nav_feed = Address::generate(env);
        cfg.usdc_feed = Address::generate(env);
    });
    let (seller, buyer) = (w.user(), w.user());
    w.exit.sell(&seller, &(100 * UNIT), &0);
    w.exit.buy(&buyer, &(105 * UNIT), &0);
    w.pass(ROUND);
    assert_eq!(w.exit.try_settle().unwrap_err().unwrap(), Error::NavMissing);
    assert_eq!(w.exit.try_cancel_round().unwrap_err().unwrap(), Error::TooEarlyToCancel);
    w.pass(ROUND);
    assert_eq!(w.exit.cancel_round(), 1);
    assert_eq!(w.exit.round(&1).status, Status::Void);
    assert_eq!(w.exit.current(), 2);
    w.exit.collect(&1, &seller, &Side::Sell);
    w.exit.collect(&1, &buyer, &Side::Buy);
    assert_eq!((w.fund.balance(&seller), w.usdc.balance(&buyer)), (LOTS, LOTS));
    assert_eq!(w.held(), (0, 0));
}

// ---------------------------------------------------------------- collecting

#[test]
fn collecting_happens_once_and_only_after_the_round() {
    let w = World::new();
    let (seller, stranger) = (w.user(), w.user());
    w.exit.sell(&seller, &(100 * UNIT), &0);
    let collect = |n: u32, who: &Address, side| w.exit.try_collect(&n, who, &side);
    assert_eq!(collect(1, &seller, Side::Sell).unwrap_err().unwrap(), Error::RoundStillOpen);
    w.settle();
    assert_eq!(collect(1, &stranger, Side::Sell).unwrap_err().unwrap(), Error::NoOrder);
    assert_eq!(collect(1, &seller, Side::Buy).unwrap_err().unwrap(), Error::NoOrder);
    assert_eq!(collect(9, &seller, Side::Sell).unwrap_err().unwrap(), Error::NoOrder);
    let expected = w.exit.receipt(&1, &seller, &Side::Sell);
    assert_eq!(w.exit.collect(&1, &seller, &Side::Sell), expected);
    assert_eq!(collect(1, &seller, Side::Sell).unwrap_err().unwrap(), Error::AlreadyCollected);
    assert_eq!(w.exit.receipt(&1, &seller, &Side::Sell), expected);
    assert_eq!(w.exit.try_round(&9).unwrap_err().unwrap(), Error::NoRound);
}

#[test]
fn anyone_can_trigger_a_payout_but_only_the_owner_is_paid() {
    let w = World::new();
    let seller = w.user();
    w.exit.sell(&seller, &(100 * UNIT), &0);
    w.settle();
    w.env.set_auths(&[]); // nobody signs
    w.exit.collect(&1, &seller, &Side::Sell);
    assert_eq!(w.fund.balance(&seller), LOTS);
}

// ---------------------------------------------------------------- deployment settings

#[test]
#[should_panic]
fn refuses_a_zero_length_round() {
    World::with(|_, cfg| cfg.round_secs = 0);
}

#[test]
#[should_panic]
fn refuses_the_same_token_on_both_sides() {
    World::with(|_, cfg| cfg.usdc = cfg.fund.clone());
}

#[test]
fn settings_are_readable() {
    let w = World::new();
    assert_eq!(w.exit.config(), w.cfg);
    let _: soroban_sdk::Val = w.cfg.into_val(&w.env);
}

// ---------------------------------------------------------------- cross-check with the model

fn pairs(text: &str) -> Vec<(i128, i128)> {
    text.split(',')
        .filter(|s| !s.is_empty())
        .map(|s| s.split_once(':').unwrap())
        .map(|(a, b)| (a.parse().unwrap(), b.parse().unwrap()))
        .collect()
}

#[test]
fn matches_the_python_model_exactly() {
    let mut traded = 0;
    for (i, line) in include_str!("../testdata/vectors.txt").lines().enumerate() {
        let f: Vec<&str> = line.split('|').collect();
        let nav: i128 = f[0].parse().unwrap();
        let (sellers, buyers) = (pairs(f[1]), pairs(f[2]));
        let (mut sells, mut buys) = ([0; STEPS], [0; STEPS]);
        sellers.iter().for_each(|(q, s)| sells[*s as usize] += q);
        buyers.iter().for_each(|(q, s)| buys[*s as usize] += q);

        let o = clearing::clear(&sells, &buys, nav);
        let want: Vec<i128> = f[3].split(',').map(|x| x.parse().unwrap()).collect();
        let got = [
            o.units, o.cash, o.supply, o.cut as i128, o.last as i128, o.last_cash, o.last_units,
            o.last_total,
        ];
        assert_eq!(got.as_slice(), want.as_slice(), "round {i}");
        let paid: Vec<_> =
            sellers.iter().map(|(q, s)| clearing::seller_payout(&o, *q, *s as u32)).collect();
        assert_eq!(paid, pairs(f[4]), "sellers in round {i}");
        let paid: Vec<_> =
            buyers.iter().map(|(q, s)| clearing::buyer_payout(&o, *q, *s as u32)).collect();
        assert_eq!(paid, pairs(f[5]), "buyers in round {i}");
        traded += (o.units > 0) as u32;
    }
    assert!(traded > 700, "too few rounds traded to mean much: {traded}");
}

#[test]
fn the_largest_allowed_numbers_do_not_overflow() {
    let full = [clearing::MAX_TOTAL; STEPS];
    for nav in [clearing::MIN_NAV, NAV, clearing::MAX_NAV] {
        let o = clearing::clear(&full, &full, nav);
        assert!(o.units > 0);
        for step in 0..STEPS as u32 {
            clearing::seller_payout(&o, clearing::MAX_TOTAL, step);
            clearing::buyer_payout(&o, clearing::MAX_TOTAL, step);
        }
    }
    assert_eq!(clearing::clear(&[0; STEPS], &full, NAV), Outcome::default());
    assert_eq!(clearing::clear(&full, &[0; STEPS], NAV), Outcome::default());
}

// ---------------------------------------------------------------- random play

/// Small deterministic random numbers (xorshift), so a failure can be replayed.
struct Rng(u64);

impl Rng {
    fn below(&mut self, n: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0 % n
    }
}

/// Everything the contract still owes, from its own public records.
fn owed(w: &World, users: &[Address]) -> (i128, i128) {
    let (mut tokens, mut usdc) = (0, 0);
    for n in 1..=w.exit.current() {
        let open = w.exit.round(&n).status == Status::Open;
        for user in users {
            for side in [Side::Sell, Side::Buy] {
                match w.exit.order(&n, user, &side) {
                    Some(o) if open && side == Side::Sell => tokens += o.amount,
                    Some(o) if open => usdc += o.amount,
                    Some(o) if !o.collected => {
                        let r = w.exit.receipt(&n, user, &side);
                        tokens += r.tokens;
                        usdc += r.usdc;
                    }
                    _ => {}
                }
            }
        }
    }
    (tokens, usdc)
}

fn random_play(seed: u64) {
    let w = World::new();
    w.env.cost_estimate().budget().reset_unlimited();
    let mut rng = Rng(seed);
    let users: Vec<Address> = (0..5).map(|_| w.user()).collect();
    let (mut settled, mut voided, mut paid) = (0, 0, 0);
    for _ in 0..160 {
        let user = &users[rng.below(5) as usize];
        let amount = (rng.below(5_000_000) as i128 + 2) * UNIT + rng.below(9_999_999) as i128;
        let step = rng.below(STEPS as u64) as u32;
        match rng.below(12) {
            0..=3 => drop(w.exit.try_sell(user, &amount, &step)),
            4..=6 => drop(w.exit.try_buy(user, &amount, &step)),
            7 => drop(w.exit.try_cancel_sell(user)),
            8 => {
                w.pass(ROUND);
                w.publish(NAV, UNIT);
                settled += w.exit.try_settle().is_ok() as u32;
            }
            9 => {
                w.pass(2 * ROUND);
                voided += w.exit.try_cancel_round().is_ok() as u32;
            }
            _ => {
                let n = rng.below(w.exit.current() as u64) as u32 + 1;
                let side = if rng.below(2) == 0 { Side::Sell } else { Side::Buy };
                paid += w.exit.try_collect(&n, user, &side).is_ok() as u32;
            }
        }
        let ((tokens, usdc), (owed_tokens, owed_usdc)) = (w.held(), owed(&w, &users));
        assert!(tokens >= owed_tokens && usdc >= owed_usdc, "seed {seed}: owes more than it holds");
        assert!(tokens - owed_tokens < 500 && usdc - owed_usdc < 500, "seed {seed}: kept too much");
    }
    assert!(settled > 0 && voided > 0 && paid > 0, "seed {seed} did too little");
    // Close the last round and pay everyone: only dust stays behind.
    w.settle();
    for n in 1..w.exit.current() {
        for user in &users {
            let _ = w.exit.try_collect(&n, user, &Side::Sell);
            let _ = w.exit.try_collect(&n, user, &Side::Buy);
        }
    }
    assert_eq!(owed(&w, &users), (0, 0));
    let (tokens, usdc) = w.held();
    assert!(tokens < 500 && usdc < 500);
}

/// Separate tests, so that they run side by side.
macro_rules! random_play_never_owes_more_than_it_holds {
    ($($name:ident: $seed:expr),*) => {$(
        #[test]
        fn $name() {
            random_play($seed);
        }
    )*};
}

random_play_never_owes_more_than_it_holds! {
    random_play_1: 1, random_play_2: 2, random_play_3: 3, random_play_4: 4,
    random_play_5: 101, random_play_6: 102, random_play_7: 103, random_play_8: 104,
    random_play_9: 201, random_play_10: 202, random_play_11: 203, random_play_12: 204
}

// ---------------------------------------------------------------- cost of the real Wasm

/// Needs `npm run build:contracts` first. Every step is used on both sides, which is the
/// most work a settlement can ever do. The network allows 400M instructions.
#[test]
#[ignore = "needs the built Wasm"]
fn settlement_fits_the_network_limits() {
    let w = World::new();
    let wasm = std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/../../build/exit.wasm")).unwrap();
    let exit = w.env.register(wasm.as_slice(), (w.cfg.clone(), NAV));
    let exit = ExitClient::new(&w.env, &exit);
    w.approve(&exit.address, true);
    for step in 0..STEPS as u32 {
        let user = w.user();
        exit.sell(&user, &((1_000 + step as i128) * UNIT), &step);
        exit.buy(&user, &((900 + step as i128) * UNIT), &step);
    }
    w.pass(ROUND);
    w.publish(NAV, UNIT);
    exit.settle();
    let used = w.env.cost_estimate().resources();
    std::println!("settle: {} instructions, {} bytes memory, {} bytes written",
        used.instructions, used.mem_bytes, used.write_bytes);
    assert!(exit.round(&1).outcome.units > 0);
    assert!(used.instructions < 200_000_000, "more than half the network limit");
}
