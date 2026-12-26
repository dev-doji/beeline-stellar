import { useCallback, useEffect, useRef, useState } from 'react'
import {
  REFLECTOR, Side, assetOf, holdings, networkTime, openOffers, orderBook, otherAsset, publishedPrices, read,
  stellarAsset
} from '../../shared/testnet.js'
import market from '../../deployments/testnet.json'
import { readMine, readPool } from './lending.js'
import { readBills } from './treasury.js'

export { market }
// Stellar's public server allows 3,600 requests an hour, and each refresh makes about a dozen.
const EVERY = 15000
/** How many finished rounds to look through for the user's orders. */
const HISTORY = 12

const price = (feed, asset) => read(feed, 'lastprice', { asset }).catch(() => null)
/** The last value read for each asset, shown while a later read fails. */
const known = {}

// The last prices seen are kept in the browser, so a return visit has something to show at once.
const SAVED = `beeline-prices-${market.navFeed}`
const big = (key, value) => (typeof value === 'bigint' ? { big: String(value) } : value)
const unbig = (key, value) => (value?.big !== undefined ? BigInt(value.big) : value)

function recall() {
  try {
    const { values, parts } = JSON.parse(localStorage.getItem(SAVED), unbig)
    // Saved prices only. Offers change too often to show old ones.
    const quotes = Object.fromEntries(Object.entries(values).map(([code, value]) => [code, { value, book: { asks: [], bids: [] }, loading: true }]))
    Object.entries(values).forEach(([code, value]) => { known[code] = value })
    return { quotes, parts }
  } catch {
    return null // nothing saved, or storage is switched off
  }
}

function remember({ quotes, parts }) {
  try {
    const values = Object.fromEntries(Object.entries(quotes).map(([code, q]) => [code, q.value]))
    localStorage.setItem(SAVED, JSON.stringify({ values, parts }, big))
  } catch {
    // storage is full or switched off: the next visit just waits for the network
  }
}

const NO_OFFERS = { asks: [], bids: [] }

/** Published value and current offers for every asset, reported as soon as they arrive. */
async function loadQuotes(arrived) {
  // All the values come in one request. The offers come from a second, faster server.
  const published = publishedPrices(market).then((found) => {
    Object.assign(known, found.values)
    arrived({
      parts: found.parts,
      quotes: Object.fromEntries(market.assets.map(({ code }) => [code, { value: known[code], book: NO_OFFERS, loading: true }]))
    })
    return found
  })
  const books = Promise.all(market.assets.map((asset) => orderBook(assetOf(market, asset.code))))
  const [{ parts }, found] = await Promise.all([published, books])
  const quotes = Object.fromEntries(market.assets.map(({ code }, i) => [code, { value: known[code], book: found[i] }]))
  return { quotes, parts }
}

/** Everything about the market. `arrived` gets the values early. */
async function loadMarket(arrived) {
  const round_ = read(market.exit, 'current').then(async (n) => [n, ...await Promise.all([
    read(market.exit, 'round', { n }),
    read(market.exit, 'preview'),
    price(market.navFeed, stellarAsset(market.fund)),
    price(REFLECTOR, otherAsset('USDC')),
    networkTime()
  ])])
  const [{ quotes, parts }, [n, round, preview, nav, usdc, now], pool, series] = await Promise.all([loadQuotes(arrived), round_, readPool(), readBills()])
  return { n, round, preview, nav, usdc, pool, series, bills: Object.fromEntries(Object.entries(series).map(([code, s]) => [code, s.price])), quotes, parts, clockGap: now - Date.now() / 1000 }
}

/** The user's orders in recent rounds, newest first. Collected ones never change, so keep them. */
async function loadOrders(address, current, cache) {
  const wanted = []
  for (let n = current; n > 0 && n > current - HISTORY; n--) {
    for (const side of [Side.Sell, Side.Buy]) wanted.push({ n, side })
  }
  const found = await Promise.all(wanted.map(async ({ n, side }) => {
    const key = `${address}-${n}-${side}`
    if (cache.has(key)) return cache.get(key)
    const order = await read(market.exit, 'order', { round: n, owner: address, side })
    if (!order) {
      if (n < current) cache.set(key, null) // a finished round takes no new orders
      return null
    }
    const entry = { key, n, side, order }
    if (n < current) {
      const [round, receipt] = await Promise.all([
        read(market.exit, 'round', { n }),
        read(market.exit, 'receipt', { round: n, owner: address, side })
      ])
      Object.assign(entry, { round, receipt })
      if (order.collected) cache.set(key, entry)
    }
    return entry
  }))
  return found.filter(Boolean)
}

/** Live market state, refreshed every few seconds and after every action. */
export function useMarket(address) {
  // Until the first full load, `state` holds only the prices and fund mix: no `round`.
  const [state, setState] = useState(recall)
  const [account, setAccount] = useState(null)
  const [offline, setOffline] = useState(false)
  const cache = useRef(new Map())
  const started = useRef(0)
  const shown = useRef(0)

  const refresh = useCallback(async () => {
    const turn = ++started.current
    try {
      const next = await loadMarket((piece) => {
        remember(piece)
        // Once the offers are on screen, a later refresh waits until it has them again.
        setState((now) => (turn < shown.current || now?.round ? now : { ...now, ...piece }))
      })
      let mine = null
      if (address) {
        const [held, offers, orders, lending, bills] = await Promise.all([
          holdings(address, market),
          openOffers(address).catch((e) => {
            if (e.response?.status === 404) return []
            throw e
          }),
          loadOrders(address, next.n, cache.current),
          readMine(address),
          holdings(address, { issuer: market.issuer, assets: market.bills ?? [] })
        ])
        const fund = market.assets[0].code
        mine = { address, usdc: held.usdc, assets: held.assets, bills: bills.assets, tokens: held.assets[fund].units, offers, orders, ...lending }
      }
      if (turn < shown.current) return // something newer is already on screen
      shown.current = turn
      setState(next)
      setAccount(mine)
      setOffline(false)
    } catch (error) {
      console.error(error)
      if (turn >= shown.current) setOffline(true)
    }
  }, [address])

  useEffect(() => {
    let timer
    let stopped = false
    const loop = async () => {
      if (!document.hidden) await refresh()
      if (!stopped) timer = setTimeout(loop, EVERY)
    }
    loop()
    return () => {
      stopped = true
      shown.current = ++started.current // drop refreshes made for the previous wallet
      clearTimeout(timer)
    }
  }, [refresh])

  return { state, account: account?.address === address ? account : null, offline, refresh }
}

/** The network's time in seconds, ticking. Computer clocks can be a minute off. */
export function useNow(clockGap = 0) {
  const [now, setNow] = useState(() => Date.now() / 1000)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() / 1000), 1000)
    return () => clearInterval(timer)
  }, [])
  return now + clockGap
}
