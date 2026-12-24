//! STAND-IN. Plays the part of a regulated issuer's approval desk for the test assets.
//!
//! The assets are ordinary Stellar assets that require approval. This contract is their
//! administrator: it approves anyone who asks and gives them free units, so the units are
//! worth nothing. A real issuer would check who is asking first.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, token::StellarAssetClient,
    Address, Env,
};

/// The most one `join` gives out.
const LIMIT: i128 = 10_000 * 10_000_000;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    BadAmount = 1,
}

#[contracttype]
enum Key {
    Admin,
}

#[contract]
pub struct TestGate;

#[contractimpl]
impl TestGate {
    pub fn __constructor(env: Env, admin: Address) {
        env.storage().instance().set(&Key::Admin, &admin);
    }

    /// Approve yourself for an asset and receive up to 10,000 test units.
    /// An account needs a trustline for the asset first.
    pub fn join(env: Env, asset: Address, who: Address, amount: i128) {
        who.require_auth();
        if !(0..=LIMIT).contains(&amount) {
            panic_with_error!(&env, Error::BadAmount);
        }
        let token = StellarAssetClient::new(&env, &asset);
        token.set_authorized(&who, &true);
        if amount > 0 {
            token.mint(&who, &amount);
        }
        keep(&env);
    }

    /// Approve someone else, such as the market contract. Only the admin can.
    pub fn admit(env: Env, asset: Address, who: Address) {
        let admin: Address = env.storage().instance().get(&Key::Admin).unwrap();
        admin.require_auth();
        StellarAssetClient::new(&env, &asset).set_authorized(&who, &true);
        keep(&env);
    }
}

fn keep(env: &Env) {
    env.storage().instance().extend_ttl(17_280 * 30, 17_280 * 60);
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::{Address as _, IssuerFlags};

    fn setup() -> (Env, TestGateClient<'static>, StellarAssetClient<'static>) {
        let env = Env::default();
        env.mock_all_auths();
        let asset = env.register_stellar_asset_contract_v2(Address::generate(&env));
        asset.issuer().set_flag(IssuerFlags::RequiredFlag);
        let gate = TestGateClient::new(&env, &env.register(TestGate, (Address::generate(&env),)));
        let token = StellarAssetClient::new(&env, &asset.address());
        token.set_admin(&gate.address);
        (env, gate, token)
    }

    #[test]
    fn approves_and_pays_out_up_to_the_limit() {
        let (env, gate, token) = setup();
        let (a, b) = (Address::generate(&env), Address::generate(&env));
        assert!(!token.authorized(&a));
        gate.join(&token.address, &a, &LIMIT);
        gate.admit(&token.address, &b);
        assert!(token.authorized(&a) && token.authorized(&b));
        let balance = soroban_sdk::token::TokenClient::new(&env, &token.address).balance(&a);
        assert_eq!(balance, LIMIT);
        assert!(gate.try_join(&token.address, &a, &(LIMIT + 1)).is_err());
        assert!(gate.try_join(&token.address, &a, &-1).is_err());
    }

    #[test]
    fn needs_the_right_signature() {
        let (env, gate, token) = setup();
        let a = Address::generate(&env);
        env.set_auths(&[]);
        assert!(gate.try_join(&token.address, &a, &1).is_err());
        assert!(gate.try_admit(&token.address, &a).is_err());
    }
}
