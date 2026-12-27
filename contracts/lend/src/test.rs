extern crate std;

use super::*;
use soroban_sdk::testutils::{Address as _, Ledger as _};
use soroban_sdk::token::StellarAssetClient;
use soroban_sdk::vec;
use test_nav::{TestNav, TestNavClient};

const START: u64 = 1_000_000;

struct World {
    env: Env,
    pool: LendClient<'static>,
    nav: TestNavClient<'static>,
    usdc: TokenClient<'static>,
    fund: TokenClient<'static>,
    lender: Address,
    borrower: Address,
    closer: Address,
    treasury: Address,
}

fn usd(n: i128) -> i128 {
    n * UNIT
}

fn world() -> World {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(START);
    let issue = || env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let (usdc, fund) = (issue(), issue());
    let feed = env.register(TestNav, (Address::generate(&env),));
    let (lender, borrower, closer, treasury) =
        (Address::generate(&env), Address::generate(&env), Address::generate(&env), Address::generate(&env));
    let config = Config {
        usdc: usdc.clone(),
        feed: feed.clone(),
        treasury: treasury.clone(),
        base_rate: 300,
        slope: 700,
        kink: 8_000,
        jump: 5_000,
        reserve_share: 1_500,
        borrow_fee: 50,
        bonus: 800,
        liquidation_fee: 200,
        price_max_age: 3_600,
        min_supply: UNIT,
        min_borrow: UNIT,
        // No extra interest on the 30 days most tests use, so their sums stay simple.
        terms: vec![&env, Term { days: 30, extra: 0 }, Term { days: 15, extra: 100 }, Term { days: 90, extra: 600 }],
    };
    let collaterals = vec![&env, Collateral { asset: fund.clone(), max_loan: 5_000, limit: 6_500 }];
    let pool = LendClient::new(&env, &env.register(Lend, (config, collaterals)));
    StellarAssetClient::new(&env, &usdc).mint(&lender, &usd(10_000));
    StellarAssetClient::new(&env, &usdc).mint(&borrower, &usd(100));
    StellarAssetClient::new(&env, &usdc).mint(&closer, &usd(10_000));
    StellarAssetClient::new(&env, &fund).mint(&borrower, &usd(1_000));
    let nav = TestNavClient::new(&env, &feed);
    nav.grow(&test_nav::Asset::Stellar(fund.clone()), &usd(20), &0);
    World {
        usdc: TokenClient::new(&env, &usdc),
        fund: TokenClient::new(&env, &fund),
        env,
        pool,
        nav,
        lender,
        borrower,
        closer,
        treasury,
    }
}

impl World {
    fn set_price(&self, price: i128) {
        self.nav.grow(&test_nav::Asset::Stellar(self.fund.address.clone()), &price, &0);
    }
    fn later(&self, seconds: u64) {
        self.env.ledger().set_timestamp(self.env.ledger().timestamp() + seconds);
    }
    fn position(&self) -> Position {
        self.pool.position(&self.borrower, &self.fund.address)
    }
    fn borrow(&self, collateral: i128, amount: i128) -> bool {
        self.borrow_for(collateral, amount, 30)
    }
    fn borrow_for(&self, collateral: i128, amount: i128, days: u32) -> bool {
        self.pool.try_borrow(&self.borrower, &self.fund.address, &collateral, &amount, &days).is_ok()
    }
    /// The pool's books match the money it really holds.
    fn check(&self) {
        let p = self.pool.pool();
        assert_eq!(self.usdc.balance(&self.pool.address), p.cash);
        assert_eq!(p.lenders, p.cash + p.borrowed - p.reserves);
    }
}

#[test]
fn lenders_and_beeline_earn_from_a_loan() {
    let w = world();
    w.pool.supply(&w.lender, &usd(1_000));
    // 100 units at $20 = $2,000, so up to $1,000 may be owed, fee included.
    assert!(!w.borrow(usd(100), usd(996)));
    assert!(w.borrow(usd(100), usd(700)));
    assert_eq!(w.position().debt, usd(700) + usd(7) / 2); // the 0.5% fee
    assert_eq!(w.pool.pool().reserves, usd(7) / 2);
    w.check();

    let before = w.pool.pool();
    // about 70% lent: 3% + 7% * 70/80
    assert!((910..=920).contains(&before.borrow_rate), "{}", before.borrow_rate);
    w.later(YEAR as u64);
    let debt = w.position().debt;
    let interest = debt - (usd(700) + usd(7) / 2);
    assert!((usd(63)..usd(66)).contains(&interest), "{interest}");
    let p = w.pool.pool();
    assert!((p.reserves - usd(7) / 2 - interest * 15 / 100).abs() <= 2);
    let (shares, worth) = w.pool.lent(&w.lender);
    assert!((worth - usd(1_000) - interest * 85 / 100).abs() <= 2);

    // Repaying everything gives the collateral back.
    assert_eq!(w.pool.repay(&w.borrower, &w.fund.address, &usd(800)), debt);
    assert_eq!(w.fund.balance(&w.borrower), usd(1_000));
    assert_eq!(w.position().debt, 0);
    w.check();
    let got = w.pool.withdraw(&w.lender, &shares);
    assert!(got > usd(1_054));
    let earned = w.pool.collect();
    assert_eq!(w.usdc.balance(&w.treasury), earned);
    assert!(earned > usd(12));
    assert!(w.usdc.balance(&w.pool.address) <= 5, "only rounding dust stays");
}

#[test]
fn lent_out_money_cannot_be_withdrawn_twice() {
    let w = world();
    let shares = w.pool.supply(&w.lender, &usd(1_000));
    assert!(w.borrow(usd(100), usd(900)));
    assert!(w.pool.try_withdraw(&w.lender, &shares).is_err());
    assert!(w.pool.try_withdraw(&w.lender, &(shares + 1)).is_err());
    assert!(w.pool.try_withdraw(&w.borrower, &1).is_err());
    // the fee is Beeline's, so a twentieth of the shares is still worth $50
    assert_eq!(w.pool.withdraw(&w.lender, &(shares / 20)), usd(50));
    w.check();
    assert!(!w.borrow(0, usd(60)), "the pool has less cash than that");
}

#[test]
fn collateral_stays_until_the_loan_allows() {
    let w = world();
    w.pool.supply(&w.lender, &usd(1_000));
    assert!(w.borrow(usd(100), usd(500)));
    assert!(w.pool.try_take_back(&w.borrower, &w.fund.address, &usd(60)).is_err());
    w.pool.take_back(&w.borrower, &w.fund.address, &usd(40));
    assert_eq!(w.fund.balance(&w.borrower), usd(940));
    assert!(w.pool.try_take_back(&w.borrower, &w.fund.address, &usd(61)).is_err());
    w.check();
}

#[test]
fn a_loan_past_its_limit_can_be_closed_and_the_rest_stays_with_the_borrower() {
    let w = world();
    w.pool.supply(&w.lender, &usd(1_000));
    assert!(w.borrow(usd(100), usd(800)));
    let price = w.position().close_price;
    w.set_price(price + 100);
    assert!(w.pool.try_liquidate(&w.closer, &w.borrower, &w.fund.address, &usd(5_000)).is_err());
    w.set_price(price - 100);
    let debt = w.position().debt;
    w.pool.liquidate(&w.closer, &w.borrower, &w.fund.address, &usd(5_000));
    let paid = usd(10_000) - w.usdc.balance(&w.closer);
    assert_eq!(paid, debt + debt * 2 / 100);
    let got = w.fund.balance(&w.closer) * (price - 100) / UNIT;
    assert!((got - debt * 108 / 100).abs() < 1_000, "8% more than the debt");
    let left = w.position();
    assert_eq!(left.debt, 0);
    assert!(left.collateral > 0);
    w.pool.take_back(&w.borrower, &w.fund.address, &left.collateral);
    w.check();
}

#[test]
fn a_crash_is_met_from_reserves_before_lenders() {
    let w = world();
    w.pool.supply(&w.lender, &usd(1_000));
    assert!(w.borrow(usd(100), usd(800)));
    w.set_price(usd(5)); // the collateral is now worth $500 against $804 owed
    w.pool.liquidate(&w.closer, &w.borrower, &w.fund.address, &usd(5_000));
    let p = w.pool.pool();
    assert_eq!(p.borrowed, 0);
    assert_eq!(p.reserves, 0);
    assert!(p.lenders < usd(1_000) && p.lenders > usd(660));
    w.check();
}

#[test]
fn without_a_fresh_price_nothing_new_is_lent_but_loans_can_be_repaid() {
    let w = world();
    w.pool.supply(&w.lender, &usd(1_000));
    assert!(w.borrow(usd(100), usd(200)));
    w.nav.publish(&test_nav::Asset::Stellar(w.fund.address.clone()), &usd(20), &START);
    w.later(3_601);
    assert!(!w.borrow(0, usd(10)));
    assert!(w.pool.try_take_back(&w.borrower, &w.fund.address, &1).is_err());
    assert!(w.pool.try_liquidate(&w.closer, &w.borrower, &w.fund.address, &usd(5_000)).is_err());
    assert!(w.borrow(usd(1), 0), "adding collateral needs no price");
    w.pool.repay(&w.borrower, &w.fund.address, &usd(300));
    assert_eq!(w.fund.balance(&w.borrower), usd(1_000));
}

#[test]
fn only_the_owner_can_act() {
    let w = world();
    w.pool.supply(&w.lender, &usd(1_000));
    assert!(w.borrow(usd(100), usd(200)));
    w.env.set_auths(&[]);
    assert!(w.pool.try_supply(&w.lender, &usd(10)).is_err());
    assert!(w.pool.try_withdraw(&w.lender, &usd(10)).is_err());
    assert!(!w.borrow(0, usd(10)));
    assert!(w.pool.try_take_back(&w.borrower, &w.fund.address, &1).is_err());
    assert!(w.pool.try_collect().is_err());
}

#[test]
fn repaying_still_works_when_interest_grows_after_signing() {
    let w = world();
    w.pool.supply(&w.lender, &usd(1_000));
    assert!(w.borrow(usd(100), usd(200)));
    let seen = w.position().debt;
    let offered = seen + seen / 1_000;
    w.later(600); // the network runs it later than it was signed
    let before = w.usdc.balance(&w.borrower);
    let paid = w.pool.repay(&w.borrower, &w.fund.address, &offered);
    // the signature is for the sum offered, which does not change while time passes
    let signed = std::format!("{:?}", w.env.auths());
    assert!(signed.contains(&std::format!("{offered}")), "{signed}");
    assert!(paid > seen && paid < offered);
    assert_eq!(before - w.usdc.balance(&w.borrower), paid, "the change came back");
    assert_eq!(w.fund.balance(&w.borrower), usd(1_000));
    w.check();
}

#[test]
fn whoever_closes_a_loan_never_pays_more_than_they_offered() {
    let w = world();
    w.pool.supply(&w.lender, &usd(1_000));
    assert!(w.borrow(usd(100), usd(800)));
    w.set_price(usd(12));
    assert!(w.pool.try_liquidate(&w.closer, &w.borrower, &w.fund.address, &usd(100)).is_err());
    w.pool.liquidate(&w.closer, &w.borrower, &w.fund.address, &usd(900));
    w.check();
}

#[test]
fn a_longer_term_costs_more_and_lenders_get_their_share() {
    let cost = |days| {
        let w = world();
        w.pool.supply(&w.lender, &usd(1_000));
        assert!(w.borrow_for(usd(100), usd(500), days));
        assert_eq!(w.position().due, START + days as u64 * 86_400);
        w.check();
        (w.position().debt - usd(500), w.pool.pool().lenders - usd(1_000))
    };
    let fee = usd(5) / 2; // 0.5% of $500
    let (short, _) = cost(15);
    let (long, to_lenders) = cost(90);
    assert_eq!(short, fee + up(usd(500) * 100 * 15, BPS * 365));
    assert_eq!(long, fee + up(usd(500) * 600 * 90, BPS * 365));
    assert!(long > short);
    assert!((to_lenders - (long - fee) * 85 / 100).abs() <= 2);
}

#[test]
fn only_the_terms_on_offer_can_be_chosen() {
    let w = world();
    w.pool.supply(&w.lender, &usd(1_000));
    assert!(!w.borrow_for(usd(100), usd(100), 45));
    assert!(!w.borrow_for(usd(100), usd(100), 0));
    assert!(w.borrow_for(usd(100), 0, 0), "adding collateral needs no term");
    assert_eq!(w.position().due, 0);
}

#[test]
fn a_loan_left_past_its_date_can_be_closed_even_though_it_is_well_covered() {
    let w = world();
    w.pool.supply(&w.lender, &usd(1_000));
    assert!(w.borrow_for(usd(100), usd(200), 15));
    let due = w.position().due;
    w.later(due + GRACE - START);
    assert!(w.pool.try_liquidate(&w.closer, &w.borrower, &w.fund.address, &usd(5_000)).is_err(), "grace");
    w.later(1);
    assert!(!w.borrow(0, usd(10)), "an overdue loan cannot grow");
    let debt = w.position().debt;
    w.pool.liquidate(&w.closer, &w.borrower, &w.fund.address, &usd(5_000));
    let left = w.position();
    assert_eq!((left.debt, left.due), (0, 0));
    let taken = w.fund.balance(&w.closer) * usd(20) / UNIT;
    assert!((taken - debt * 108 / 100).abs() < 1_000, "8% more than the debt, no more");
    assert!(left.collateral > usd(80), "the rest stays with the borrower");
    w.check();
}

#[test]
fn borrowing_more_restarts_the_term_and_repaying_ends_it() {
    let w = world();
    w.pool.supply(&w.lender, &usd(1_000));
    assert!(w.borrow_for(usd(100), usd(200), 15));
    w.later(10 * 86_400);
    assert!(w.borrow_for(0, usd(1), 90));
    assert_eq!(w.position().due, w.env.ledger().timestamp() + 90 * 86_400);
    let debt = w.position().debt;
    assert!(debt > usd(204), "the 90 days are charged on all that is owed");
    w.pool.repay(&w.borrower, &w.fund.address, &usd(100));
    assert!(w.position().due > 0);
    w.pool.repay(&w.borrower, &w.fund.address, &usd(200));
    assert_eq!(w.position().due, 0);
    w.check();
}
