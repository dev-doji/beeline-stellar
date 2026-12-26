// How a sale happens, decided for the user. If buyers can take it all now at a fair price, it is sold
// now. If not, it joins the fund's exit round, where everyone selling gets one price, and the app
// finishes it: the user never has to know what a round is.
import { useEffect, useRef } from 'react'
import { Side, UNIT, call, quote, read } from '../../shared/testnet.js'
import { money } from './Markets.jsx'
import { market } from './useMarket.js'
import { getTestMoney, testBuyer } from './wallet.js'

/** The most a round sale may come out below the fund's value, in 0.05% steps. 20 is 1%. */
const SELL_STEP = 20
const BUYER_STEP = 4
/** Seconds after closing before a stuck round can be cancelled. Matches scripts/deploy.mjs. */
export const VOID_WAIT = 300
const RETRY = 45_000

const sum = (list) => list.reduce((a, b) => a + b, 0n)
export const roundBusy = (round) => Boolean(round) && [...round.sells, ...round.buys].some((x) => x > 0n)

/** Which way a sale of `units` would go: `now`, `queue` (an exit round) or `wait` (an offer). */
export function planSale({ state, asset, units }) {
  const price = state?.quotes[asset.code]
  if (!price || price.loading || price.value === undefined || units === 0n) return null
  const got = quote(price.book, false, units)
  const floor = (price.value * BigInt(10_000 - SELL_STEP * 5)) / 10_000n
  const least = (units * floor) / UNIT
  if (got.filled && got.got >= least) return { way: 'now', dollars: got.got, least }
  if (asset.contract === market.fund && state.round && !state.preview.problem) {
    return { way: 'queue', dollars: (units * price.value) / UNIT, least }
  }
  return { way: 'wait', dollars: least, least, each: floor }
}

/** Put units into the round, closing a finished one first. */
export async function queueSale({ wallet, state, account, units, now }) {
  if (now >= Number(state.round.closes) && roundBusy(state.round)) {
    await call(market.exit, 'settle', {}, wallet).catch((error) => {
      if (error.code !== 1007) throw error // someone else closed it first
    })
  }
  const mine = account?.orders.find((o) => o.n === state.n && o.side === Side.Sell && now < Number(state.round.closes))
  return call(market.exit, 'sell', { from: wallet.address, units, max_step: mine ? mine.order.step : SELL_STEP }, wallet)
}

/** STAND-IN for other people: a second test account that buys, so someone trying alone can sell. */
async function testBuy(cash) {
  const buyer = testBuyer()
  const order = { from: buyer.address, cash, min_step: BUYER_STEP }
  for (let tries = 1; ; tries++) {
    try {
      return await call(market.exit, 'buy', order, buyer)
    } catch (error) {
      if (tries === 4) throw error
      await getTestMoney(buyer) // first use, or not enough money yet
    }
  }
}

async function collect(wallet, list) {
  let last
  let [cash, units] = [0n, 0n]
  for (const { n, side } of list) {
    const order = { round: n, owner: wallet.address, side }
    const owed = await read(market.exit, 'receipt', order)
    last = await call(market.exit, 'collect', order, wallet)
    cash += owed.usdc
    units += owed.tokens
  }
  return { hash: last.hash, cash, units }
}

/** Close the round if it needs it, then hand over everything owed. */
export async function finishSale({ wallet, state, waiting, ready, now }) {
  const due = [...ready]
  if (waiting.length) {
    const stuck = state.preview.problem && now >= Number(state.round.closes) + VOID_WAIT
    await call(market.exit, stuck ? 'cancel_round' : 'settle', {}, wallet).catch((error) => {
      if (error.code !== 1007) throw error
    })
    due.push(...waiting)
  }
  return collect(wallet, due)
}

export function saleSaid({ cash, units }) {
  if (cash === 0n) return 'Your sale did not go through this time, so your units are back. You can try again.'
  return `Your sale is done. You received ${money(cash)}${units > 0n ? `. Some did not sell and came back to you` : ''}.`
}

/** What the user has in rounds: still waiting, or finished and not yet handed over. */
export function salesOf(state, account) {
  const orders = account?.orders ?? []
  return {
    waiting: state?.round ? orders.filter((o) => o.n === state.n && !o.receipt) : [],
    ready: orders.filter((o) => o.receipt && !o.order.collected)
  }
}

/**
 * Finishes sales for an account kept here, which can sign without asking, and brings the test buyer.
 * A wallet extension has to ask its owner, so there the user gets a button.
 */
export function useAutoSale({ wallet, state, account, now, busy, run }) {
  const tried = useRef(new Map())
  useEffect(() => {
    if (busy || !wallet || !state?.round || !account) return
    const fresh = (key) => Date.now() - (tried.current.get(key) ?? 0) > RETRY
    const { waiting, ready } = salesOf(state, account)
    const closes = Number(state.round.closes)
    const stopped = Boolean(state.preview.problem)
    const due = waiting.length > 0 && now >= closes + 3 && (!stopped || now >= closes + VOID_WAIT)

    if (wallet.local && (due || ready.length)) {
      const key = `finish-${[...ready, ...(due ? waiting : [])].map((o) => o.key).join()}`
      if (!fresh(key)) return
      tried.current.set(key, Date.now())
      run('Finishing your sale…', () => finishSale({ wallet, state, waiting: due ? waiting : [], ready, now }), saleSaid)
      return
    }

    const value = state.quotes[market.assets[0].code]?.value
    const selling = waiting.filter((o) => o.side === Side.Sell)
    if (!selling.length || value === undefined || stopped || now >= closes - 30) return
    const needed = (sum(state.round.sells) * value) / UNIT
    const short = needed - sum(state.round.buys)
    const key = `buyer-${state.n}`
    if (short <= UNIT || !fresh(key)) return
    tried.current.set(key, Date.now())
    run('Finding you a buyer (a test buyer, in this test version)…', () => testBuy(short), 'A buyer joined. Your sale is on its way.')
  }, [wallet, state, account, now, busy, run])
}
