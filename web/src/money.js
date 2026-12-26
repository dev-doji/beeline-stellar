import { Side, UNIT } from '../../shared/testnet.js'
import { market } from './useMarket.js'

/**
 * What the account is worth: cash, each fund at its published value, and whatever an exit round is
 * holding for it, plus money lent and funds locked for loans, less what is owed. `total` is undefined until every fund held has a price, or it would read too low.
 */
export function worthOf(state, account) {
  const value = (code) => state?.quotes[code]?.value
  const worth = (code) => {
    const units = account?.assets[code]?.units
    return value(code) !== undefined && units !== undefined ? (units * value(code)) / UNIT : undefined
  }
  if (!account) return { worth, inRounds: 0n, lent: 0n, locked: 0n, owed: 0n, billed: 0n, total: undefined }
  const each = value(market.assets[0].code) // rounds are only for the first fund
  let inRounds = 0n
  for (const { side, order, receipt } of account.orders) {
    if (order.collected) continue
    const units = receipt ? receipt.tokens : side === Side.Sell ? order.amount : 0n
    const cash = receipt ? receipt.usdc : side === Side.Buy ? order.amount : 0n
    inRounds += cash + (units * (each ?? 0n)) / UNIT
  }
  const loan = (code) => account.loans?.[code]
  const lent = account.lent?.[1] ?? 0n
  let locked = 0n
  let owed = 0n
  for (const { code } of market.assets) {
    locked += ((loan(code)?.collateral ?? 0n) * (value(code) ?? 0n)) / UNIT
    owed += loan(code)?.debt ?? 0n
  }
  let billed = 0n
  for (const { code } of market.bills ?? []) {
    billed += ((account.bills?.[code]?.units ?? 0n) * (state?.bills?.[code] ?? 0n)) / UNIT
  }
  const priced = market.assets.every(({ code }) => !(account.assets[code].units || loan(code)?.collateral) || value(code) !== undefined) && (!inRounds || each !== undefined)
  const total = priced ? market.assets.reduce((sum, { code }) => sum + (worth(code) ?? 0n), account.usdc + inRounds + lent + locked + billed - owed) : undefined
  return { worth, inRounds, lent, locked, owed, billed, total }
}
