import { useCallback, useEffect, useRef, useState } from 'react'
import {
  REFLECTOR, Side, assetOf, holdings, networkTime, openOffers, orderBook, otherAsset, read, stellarAsset
} from '../../shared/testnet.js'
import market from '../../deployments/testnet.json'

export { market }
// Stellar's public server allows 3,600 requests an hour, and each refresh makes about a dozen.
const EVERY = 15000
/** How many finished rounds to look through for the user's orders. */
const HISTORY = 12

const price = (feed, asset) => read(feed, 'lastprice', { asset }).catch(() => null)
/** The last value read for each asset, shown while a later read fails. */
const known = {}

/** Published value and current offers for every asset. */
async function loadQuotes() {
  const found = await Promise.all(market.assets.map(async (asset) => {
    const [published, book] = await Promise.all([
      asset.kind === 'index'
        ? read(market.index, 'value').then((value) => ({ price: value }), () => null)
        : price(market.navFeed, stellarAsset(asset.contract)),
      orderBook(assetOf(market, asset.code))
    ])
    known[asset.code] = published?.price ?? known[asset.code]
    return [asset.code, { value: known[asset.code], book }]
  }))
  return Object.fromEntries(found)
}

async function loadMarket() {
  const n = await read(market.exit, 'current')
  const [round, preview, nav, usdc, now, quotes, parts] = await Promise.all([
    read(market.exit, 'round', { n }),
    read(market.exit, 'preview'),
    price(market.navFeed, stellarAsset(market.fund)),
    price(REFLECTOR, otherAsset('USDC')),
    networkTime(),
    loadQuotes(),
    market.index ? read(market.index, 'parts') : []
  ])
  return { n, round, preview, nav, usdc, quotes, parts, clockGap: now - Date.now() / 1000 }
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
  const [state, setState] = useState(null)
  const [account, setAccount] = useState(null)
  const [offline, setOffline] = useState(false)
  const cache = useRef(new Map())
  const started = useRef(0)
  const shown = useRef(0)

  const refresh = useCallback(async () => {
    const turn = ++started.current
    try {
      const next = await loadMarket()
      let mine = null
      if (address) {
        const [held, offers, orders] = await Promise.all([
          holdings(address, market),
          openOffers(address).catch((e) => {
            if (e.response?.status === 404) return []
            throw e
          }),
          loadOrders(address, next.n, cache.current)
        ])
        const fund = market.assets[0].code
        mine = { address, usdc: held.usdc, assets: held.assets, tokens: held.assets[fund].units, offers, orders }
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
