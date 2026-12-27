// Reading and using the lending pool, and the numbers the screens show about it.
import { UNIT, call, read } from '../../shared/testnet.js'
import { market } from './useMarket.js'

/** The same as the deployed contract's settings, for working things out before asking it. */
export const FEE_BPS = 50n
export const MAX_BPS = 5000n
export const LIMIT_BPS = 6500n
export const RESERVE_PERCENT = 15
/** The lengths of loan on offer, and the extra yearly rate each costs, in basis points. */
export const TERMS = [{ days: 15, extra: 100n }, { days: 30, extra: 300n }, { days: 90, extra: 600n }]
export const GRACE_DAYS = 3

/** A contract time, in seconds, as a date: "26 Jan 2027". */
export const dueDate = (seconds) => new Date(Number(seconds) * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export const percent = (bps) => `${(Number(bps) / 100).toFixed(2)}%`
/** For a rate too small to show in two places, which is not the same as nothing. */
export const earnRate = (pool) => (pool.supply_rate === 0 && pool.borrowed > 0n ? 'under 0.01%' : percent(pool.supply_rate))

export const readPool = () => (market.lend ? read(market.lend, 'pool') : Promise.resolve(null))

/** The user's loans, one for each fund, and what they have lent. */
export async function readMine(address) {
  if (!market.lend) return { loans: {}, lent: [0n, 0n] }
  const [lent, ...positions] = await Promise.all([
    read(market.lend, 'lent', { who: address }),
    ...market.assets.map(({ contract }) => read(market.lend, 'position', { who: address, asset: contract }))
  ])
  return { lent, loans: Object.fromEntries(market.assets.map(({ code }, i) => [code, positions[i]])) }
}

const up = (a, b) => (a + b - 1n) / b

/**
 * What borrowing `amount` for `term` would take: the fee, the term's interest, how many units must
 * be locked to leave the loan at `share` of their value, and the price below which they would be sold.
 */
export function plan({ amount, share, price, loan, term }) {
  const fee = up(amount * FEE_BPS, 10_000n)
  const interest = up(((loan?.debt ?? 0n) + amount) * term.extra * BigInt(term.days), 10_000n * 365n)
  const owed = (loan?.debt ?? 0n) + amount + fee + interest
  const needed = up(up(owed * 10_000n, share) * UNIT, price)
  const lock = needed > (loan?.collateral ?? 0n) ? needed - (loan?.collateral ?? 0n) : 0n
  const locked = (loan?.collateral ?? 0n) + lock
  const sellBelow = up(up(owed * 10_000n, LIMIT_BPS) * UNIT, locked)
  return { fee, interest, owed, lock, sellBelow }
}

const contract = () => market.lend
export const borrow = (signer, asset, collateral, amount, days) =>
  call(contract(), 'borrow', { who: signer.address, asset: asset.contract, collateral, amount, days }, signer)
export const repay = (signer, asset, amount) => call(contract(), 'repay', { who: signer.address, asset: asset.contract, amount }, signer)
export const supply = (signer, amount) => call(contract(), 'supply', { who: signer.address, amount }, signer)
export const withdraw = (signer, shares) => call(contract(), 'withdraw', { who: signer.address, shares }, signer)
