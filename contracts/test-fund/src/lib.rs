//! STAND-IN. A pretend fund token with an approved-holder list. Anyone can approve
//! themselves and take free tokens through `faucet`, so it is worth nothing.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error,
    token::TokenInterface,
    Address, Env, MuxedAddress, String,
};

use soroban_token_sdk::events::{Burn, Mint, Transfer};

const FAUCET: i128 = 10_000 * 10_000_000;
const KEEP: u32 = 17_280 * 60;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NotApproved = 1,
    BadAmount = 2,
    NotEnough = 3,
    AllowanceTooLow = 4,
    BadExpiry = 5,
}

#[contracttype]
enum Key {
    Admin,
    Allowed(Address),
    Balance(Address),
    Allowance(Address, Address),
}

#[contracttype]
#[derive(Clone)]
struct Allowance {
    amount: i128,
    until: u32,
}

#[contract]
pub struct TestFund;

#[contractimpl]
impl TestFund {
    pub fn __constructor(env: Env, admin: Address) {
        env.storage().instance().set(&Key::Admin, &admin);
    }

    pub fn allowed(env: Env, account: Address) -> bool {
        env.storage().persistent().get(&Key::Allowed(account)).unwrap_or(false)
    }

    pub fn set_allowed(env: Env, account: Address, allowed: bool) {
        admin(&env).require_auth();
        set_allowed(&env, account, allowed);
    }

    pub fn mint(env: Env, to: Address, amount: i128) {
        admin(&env).require_auth();
        mint(&env, to, amount);
    }

    /// Approve yourself and receive 10,000 pretend tokens.
    pub fn faucet(env: Env, to: Address) {
        to.require_auth();
        set_allowed(&env, to.clone(), true);
        mint(&env, to, FAUCET);
    }
}

#[contractimpl]
impl TokenInterface for TestFund {
    fn allowance(env: Env, from: Address, spender: Address) -> i128 {
        let found: Option<Allowance> =
            env.storage().temporary().get(&Key::Allowance(from, spender));
        found.filter(|a| a.until >= env.ledger().sequence()).map_or(0, |a| a.amount)
    }

    fn approve(env: Env, from: Address, spender: Address, amount: i128, until: u32) {
        from.require_auth();
        check_amount(&env, amount);
        if amount > 0 && until < env.ledger().sequence() {
            panic_with_error!(&env, Error::BadExpiry);
        }
        set_allowance(&env, from, spender, Allowance { amount, until });
    }

    fn balance(env: Env, id: Address) -> i128 {
        env.storage().persistent().get(&Key::Balance(id)).unwrap_or(0)
    }

    fn transfer(env: Env, from: Address, to: MuxedAddress, amount: i128) {
        from.require_auth();
        move_tokens(&env, from.clone(), to.address(), amount);
        Transfer { from, to: to.address(), to_muxed_id: to.id(), amount }.publish(&env);
    }

    fn transfer_from(env: Env, spender: Address, from: Address, to: Address, amount: i128) {
        spender.require_auth();
        spend_allowance(&env, &from, &spender, amount);
        move_tokens(&env, from.clone(), to.clone(), amount);
        Transfer { from, to, to_muxed_id: None, amount }.publish(&env);
    }

    fn burn(env: Env, from: Address, amount: i128) {
        from.require_auth();
        take(&env, from.clone(), amount);
        Burn { from, amount }.publish(&env);
    }

    fn burn_from(env: Env, spender: Address, from: Address, amount: i128) {
        spender.require_auth();
        spend_allowance(&env, &from, &spender, amount);
        take(&env, from.clone(), amount);
        Burn { from, amount }.publish(&env);
    }

    fn decimals(_env: Env) -> u32 {
        7
    }

    fn name(env: Env) -> String {
        String::from_str(&env, "Beeline Test Fund (pretend)")
    }

    fn symbol(env: Env) -> String {
        String::from_str(&env, "TFUND")
    }
}

fn admin(env: &Env) -> Address {
    env.storage().instance().get(&Key::Admin).unwrap()
}

fn set_allowed(env: &Env, account: Address, allowed: bool) {
    let key = Key::Allowed(account);
    env.storage().persistent().set(&key, &allowed);
    env.storage().persistent().extend_ttl(&key, KEEP / 2, KEEP);
    env.storage().instance().extend_ttl(KEEP / 2, KEEP);
}

fn check_amount(env: &Env, amount: i128) {
    if amount < 0 {
        panic_with_error!(env, Error::BadAmount);
    }
}

fn set_balance(env: &Env, id: Address, amount: i128) {
    let key = Key::Balance(id);
    env.storage().persistent().set(&key, &amount);
    env.storage().persistent().extend_ttl(&key, KEEP / 2, KEEP);
}

fn take(env: &Env, from: Address, amount: i128) {
    check_amount(env, amount);
    let balance = TestFund::balance(env.clone(), from.clone());
    if balance < amount {
        panic_with_error!(env, Error::NotEnough);
    }
    set_balance(env, from, balance - amount);
}

fn give(env: &Env, to: Address, amount: i128) {
    check_amount(env, amount);
    if !TestFund::allowed(env.clone(), to.clone()) {
        panic_with_error!(env, Error::NotApproved);
    }
    let balance = TestFund::balance(env.clone(), to.clone());
    set_balance(env, to, balance + amount);
}

fn move_tokens(env: &Env, from: Address, to: Address, amount: i128) {
    take(env, from, amount);
    give(env, to, amount);
}

fn mint(env: &Env, to: Address, amount: i128) {
    give(env, to.clone(), amount);
    Mint { to, to_muxed_id: None, amount }.publish(env);
}

fn set_allowance(env: &Env, from: Address, spender: Address, allowance: Allowance) {
    let key = Key::Allowance(from, spender);
    let live_for = allowance.until.saturating_sub(env.ledger().sequence());
    env.storage().temporary().set(&key, &allowance);
    if live_for > 0 {
        env.storage().temporary().extend_ttl(&key, live_for, live_for);
    }
}

fn spend_allowance(env: &Env, from: &Address, spender: &Address, amount: i128) {
    check_amount(env, amount);
    let key = Key::Allowance(from.clone(), spender.clone());
    let left = TestFund::allowance(env.clone(), from.clone(), spender.clone());
    if left < amount {
        panic_with_error!(env, Error::AllowanceTooLow);
    }
    if amount > 0 {
        let old: Allowance = env.storage().temporary().get(&key).unwrap();
        set_allowance(env, from.clone(), spender.clone(), Allowance { amount: left - amount, ..old });
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::{Address as _, Ledger as _};

    fn setup() -> (Env, TestFundClient<'static>, Address, Address) {
        let env = Env::default();
        env.mock_all_auths();
        let fund = TestFundClient::new(&env, &env.register(TestFund, (Address::generate(&env),)));
        let (a, b) = (Address::generate(&env), Address::generate(&env));
        (env, fund, a, b)
    }

    #[test]
    fn only_approved_holders_can_receive() {
        let (_, fund, a, b) = setup();
        fund.faucet(&a);
        assert!(fund.allowed(&a) && !fund.allowed(&b));
        assert_eq!(fund.try_transfer(&a, &b, &5), Err(Ok(Error::NotApproved.into())));
        assert_eq!(fund.balance(&a), FAUCET);
        fund.set_allowed(&b, &true);
        fund.transfer(&a, &b, &5);
        assert_eq!((fund.balance(&a), fund.balance(&b)), (FAUCET - 5, 5));
        assert_eq!(fund.try_transfer(&b, &a, &6), Err(Ok(Error::NotEnough.into())));
        assert_eq!(fund.try_transfer(&b, &a, &-1), Err(Ok(Error::BadAmount.into())));
        fund.transfer(&b, &b, &5);
        assert_eq!(fund.balance(&b), 5);
    }

    #[test]
    fn allowances_are_spent_and_expire() {
        let (env, fund, a, b) = setup();
        fund.faucet(&a);
        fund.approve(&a, &b, &10, &(env.ledger().sequence() + 50));
        fund.transfer_from(&b, &a, &a, &4);
        fund.burn_from(&b, &a, &1);
        assert_eq!((fund.allowance(&a, &b), fund.balance(&a)), (5, FAUCET - 1));
        assert_eq!(fund.try_burn_from(&b, &a, &6), Err(Ok(Error::AllowanceTooLow.into())));
        env.ledger().with_mut(|l| l.sequence_number += 51);
        assert_eq!(fund.allowance(&a, &b), 0);
    }

    #[test]
    fn minting_and_approving_need_the_admin() {
        let (env, fund, a, _) = setup();
        env.set_auths(&[]);
        assert!(fund.try_mint(&a, &5).is_err());
        assert!(fund.try_set_allowed(&a, &true).is_err());
        assert!(fund.try_faucet(&a).is_err());
    }
}
