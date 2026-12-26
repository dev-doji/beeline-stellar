// Reading and using the test bill contract (contracts/bill).
import { UNIT, call, read } from '../../shared/testnet.js'
import { market } from './useMarket.js'

export const readBills = async () => Object.fromEntries(
  await Promise.all((market.bills ?? []).map(async ({ code, series }) => [code, await read(series, 'info')])))

const up = (a, b) => (a + b - 1n) / b

/** What buying `units` new bills costs now, fee included, and the most to sign for. */
export function cost(info, units) {
  const price = up(units * info.price, UNIT)
  const total = price + up(price * BigInt(info.terms.fee), 10_000n)
  // The price keeps rising while the purchase is on its way; whatever is not needed comes back.
  return { total, most: total + total / 200n + 1n }
}

export const buyBill = (signer, bill, units, most) => call(bill.series, 'buy', { who: signer.address, units, most }, signer)
export const redeemBill = (signer, bill, units) => call(bill.series, 'redeem', { who: signer.address, units }, signer)
export const openBill = (signer, bill) => call(bill.series, 'open', { who: signer.address }, signer)
