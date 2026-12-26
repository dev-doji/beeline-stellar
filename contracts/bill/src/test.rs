use super::*;
use soroban_sdk::testutils::{Address as _, IssuerFlags, Ledger as _};

const START: u64 = 1_000_000;
const END: u64 = START + 364 * 86_400;

struct World {
    env: Env,
    bill: BillClient<'static>,
    usdc: TokenClient<'static>,
    token: TokenClient<'static>,
    issuer: Address,
    holder: Address,
}

fn usd(n: i128) -> i128 {
    n * UNIT
}

fn world() -> World {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(START);
    let usdc = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let asset = env.register_stellar_asset_contract_v2(Address::generate(&env));
    asset.issuer().set_flag(IssuerFlags::RequiredFlag);
    let (issuer, holder) = (Address::generate(&env), Address::generate(&env));
    // $80 today, $100 at the end, 0.25% fee
    let id = env.register(Bill, (usdc.clone(), asset.address(), issuer.clone(), usd(80), usd(100), END, 25u32));
    StellarAssetClient::new(&env, &asset.address()).set_admin(&id);
    StellarAssetClient::new(&env, &usdc).mint(&issuer, &usd(1_000));
    StellarAssetClient::new(&env, &usdc).mint(&holder, &usd(1_000));
    World {
        bill: BillClient::new(&env, &id),
        usdc: TokenClient::new(&env, &usdc),
        token: TokenClient::new(&env, &asset.address()),
        env,
        issuer,
        holder,
    }
}

#[test]
fn bought_below_face_and_paid_in_full_at_the_end() {
    let w = world();
    w.bill.back(&w.issuer, &usd(200)); // covers the $20 discount on ten bills
    assert_eq!(w.bill.info().available, usd(10));
    let paid = w.bill.buy(&w.holder, &usd(10), &usd(900));
    assert_eq!(paid, usd(802)); // $800 and the $2 fee
    assert_eq!(w.usdc.balance(&w.holder), usd(198), "the rest came back");
    assert_eq!(w.usdc.balance(&w.issuer), usd(802), "the fee");
    assert_eq!(w.token.balance(&w.holder), usd(10));
    assert_eq!(w.usdc.balance(&w.bill.address), usd(1_000), "every bill's face value is there");

    assert!(w.bill.try_redeem(&w.holder, &usd(10)).is_err(), "not before the end date");
    w.env.ledger().set_timestamp(START + 182 * 86_400);
    assert_eq!(w.bill.info().price, usd(90), "halfway there");
    w.env.ledger().set_timestamp(END);
    assert_eq!(w.bill.redeem(&w.holder, &usd(10)), usd(1_000));
    assert_eq!(w.usdc.balance(&w.holder), usd(1_198));
    assert_eq!(w.token.balance(&w.holder), 0);
    assert!(w.bill.try_buy(&w.holder, &usd(1), &usd(200)).is_err(), "closed");
}

#[test]
fn nothing_is_sold_that_is_not_already_paid_for() {
    let w = world();
    assert!(w.bill.try_buy(&w.holder, &usd(1), &usd(100)).is_err(), "nothing put up");
    w.bill.back(&w.issuer, &usd(200));
    assert!(w.bill.try_buy(&w.holder, &usd(11), &usd(1_000)).is_err());
    w.bill.buy(&w.holder, &usd(5), &usd(500));
    // the issuer can take back only what backs no bill
    assert_eq!(w.bill.take_surplus(), usd(100));
    assert!(w.bill.try_take_surplus().is_err());
    w.env.ledger().set_timestamp(END + 1);
    assert_eq!(w.bill.redeem(&w.holder, &usd(5)), usd(500));
}

#[test]
fn a_buyer_never_pays_more_than_they_signed_for() {
    let w = world();
    w.bill.back(&w.issuer, &usd(200));
    assert!(w.bill.try_buy(&w.holder, &usd(1), &usd(80)).is_err(), "the fee does not fit");
    w.env.ledger().set_timestamp(START + 3_600);
    assert!(w.bill.buy(&w.holder, &usd(1), &usd(81)) <= usd(81));
}

#[test]
fn only_the_owner_can_act() {
    let w = world();
    w.bill.back(&w.issuer, &usd(200));
    w.bill.buy(&w.holder, &usd(1), &usd(100));
    w.env.ledger().set_timestamp(END);
    w.env.set_auths(&[]);
    assert!(w.bill.try_redeem(&w.holder, &usd(1)).is_err());
    assert!(w.bill.try_take_surplus().is_err());
    assert!(w.bill.try_open(&w.holder).is_err());
}
