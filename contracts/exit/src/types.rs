use soroban_sdk::{contracterror, contractevent, contracttype, Address, Vec};

use crate::oracle::Asset;

/// Numbered from 1001 so they cannot be mistaken for the errors of the tokens we call, which
/// pass through unchanged.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    BadSettings = 1001,
    BadAmount = 1002,
    BadStep = 1003,
    TooSmall = 1004,
    TooLarge = 1005,
    RoundClosed = 1006,
    RoundStillOpen = 1007,
    TooEarlyToCancel = 1008,
    NotApproved = 1009,
    StepMismatch = 1010,
    NoOrder = 1011,
    AlreadyCollected = 1012,
    NoRound = 1013,
    // Price checks. Nothing trades while any of these holds.
    NavMissing = 1020,
    NavInvalid = 1021,
    NavStale = 1022,
    NavFromFuture = 1023,
    NavJumped = 1024,
    UsdcMissing = 1025,
    UsdcStale = 1026,
    UsdcOffPeg = 1027,
}

/// Fixed at deployment. Nobody can change it afterwards.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub fund: Address,
    pub usdc: Address,
    pub nav_feed: Address,
    pub usdc_feed: Address,
    pub usdc_asset: Asset,
    /// Seconds a round takes orders.
    pub round_secs: u64,
    /// Seconds after closing before a stuck round can be cancelled.
    pub void_wait_secs: u64,
    pub nav_max_age: u64,
    pub nav_max_move_bps: u32,
    pub usdc_max_age: u64,
    pub usdc_max_gap_bps: u32,
    /// Smallest order, in USDC units.
    pub min_order: i128,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Side {
    Sell = 0,
    Buy = 1,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Status {
    Open = 0,
    Settled = 1,
    Void = 2,
}

/// The result of matching. All zero when nothing traded.
#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct Outcome {
    /// Fund value used.
    pub nav: i128,
    /// Tokens sold.
    pub units: i128,
    /// USDC paid for them.
    pub cash: i128,
    /// Tokens offered by the accepted sellers.
    pub supply: i128,
    /// Sellers whose limit is at least this step were accepted.
    pub cut: u32,
    /// Last buyer step reached, and what happened in it.
    pub last: u32,
    pub last_cash: i128,
    pub last_units: i128,
    pub last_total: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Round {
    pub opens: u64,
    pub closes: u64,
    pub status: Status,
    /// Tokens offered at each discount step.
    pub sells: Vec<i128>,
    /// USDC offered at each discount step.
    pub buys: Vec<i128>,
    pub outcome: Outcome,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Order {
    pub amount: i128,
    pub step: u32,
    pub collected: bool,
}

/// What an order pays out: the trade, and the part handed back.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Receipt {
    pub tokens: i128,
    pub usdc: i128,
}

/// What would happen if the current round were settled now.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Preview {
    /// Zero if the price checks pass, otherwise the `Error` code that would stop the round.
    pub problem: u32,
    pub outcome: Outcome,
}

#[contracttype]
pub enum Key {
    Config,
    Current,
    LastNav,
    Round(u32),
    Order(u32, Address, Side),
}

#[contractevent]
pub struct Ordered {
    #[topic]
    pub round: u32,
    #[topic]
    pub owner: Address,
    pub side: Side,
    pub amount: i128,
    pub step: u32,
}

#[contractevent]
pub struct SellCancelled {
    #[topic]
    pub round: u32,
    #[topic]
    pub owner: Address,
    pub amount: i128,
}

#[contractevent]
pub struct RoundSettled {
    #[topic]
    pub round: u32,
    pub nav: i128,
    pub units: i128,
    pub cash: i128,
}

#[contractevent]
pub struct RoundCancelled {
    #[topic]
    pub round: u32,
}

#[contractevent]
pub struct Collected {
    #[topic]
    pub round: u32,
    #[topic]
    pub owner: Address,
    pub side: Side,
    pub tokens: i128,
    pub usdc: i128,
}
