import { useState } from 'react'
import {
  UNIT, assetOf, cancelOperation, format, offerOperation, quote as quoteFor, submit, toUnits, tradeNow
} from '../../shared/testnet.js'
import { money } from './Markets.jsx'
import { market } from './useMarket.js'

/** How much worse than the quoted result an instant trade may come out before it is refused. */
const SLIPPAGE_BPS = 50n

export function OrderBook({ quote }) {
  const side = (levels, title, empty) => (
    <table>
      <caption>{title}</caption>
      <thead><tr><th scope="col">Price (USDC)</th><th scope="col">Units</th></tr></thead>
      <tbody>
        {levels.slice(0, 6).map((level, i) => (
          <tr key={i}><td>{format(level.price, 4)}</td><td>{format(level.amount)}</td></tr>
        ))}
        {levels.length === 0 && <tr><td colSpan="2" className="note">{empty}</td></tr>}
      </tbody>
    </table>
  )
  return (
    <section className="panel book" aria-labelledby="book-title">
      <h2 id="book-title">Offers on Stellar</h2>
      {!quote && <p className="note">Loading…</p>}
      {quote && (
        <div>
          {side(quote.book.asks, 'Selling to you', 'No one is selling yet.')}
          {side(quote.book.bids, 'Buying from you', 'No one is buying yet.')}
        </div>
      )}
    </section>
  )
}

/** Parse an input, keeping the reason it is wrong. */
function read(text) {
  if (!text) return { value: 0n, problem: '' }
  try {
    const value = toUnits(text)
    return { value, problem: value === 0n ? 'Enter a number above zero.' : '' }
  } catch (error) {
    return { value: 0n, problem: error.message }
  }
}

export function TradeForm({ asset, quote, account, wallet, busy, run }) {
  const [buying, setBuying] = useState(true)
  const [atOnce, setAtOnce] = useState(true)
  const [amountText, setAmount] = useState('')
  const [priceText, setPrice] = useState('')
  const held = account?.assets[asset.code]

  const amount = read(amountText)
  const price = read(priceText)
  // At once, a buyer says how much USDC to spend. Everything else is counted in units.
  const inCash = atOnce && buying
  const cost = !atOnce && buying ? (amount.value * price.value) / UNIT : 0n
  const have = buying ? account?.usdc : held?.units
  const needed = !atOnce && buying ? cost : amount.value
  const short = account && needed > (have ?? 0n)
  const estimate = atOnce && quote && amount.value > 0n ? quoteFor(quote.book, buying, amount.value) : null

  let problem = amount.problem || (atOnce ? '' : price.problem)
  if (!problem && short) problem = `You have ${format(have ?? 0n)} ${buying ? 'USDC' : asset.code}.`
  if (!problem && estimate && !estimate.filled) problem = 'There are not enough offers for that amount.'
  const ready = wallet && held?.approved && amount.value > 0n && (atOnce ? estimate?.filled : price.value > 0n) && !problem

  const choose = (change) => {
    change()
    setAmount('')
    setPrice('')
  }

  const submitTrade = async (event) => {
    event.preventDefault()
    const token = assetOf(market, asset.code)
    const verb = buying ? 'Buying' : 'Selling'
    const sent = atOnce
      ? await run(`${verb}…`, () => tradeNow(wallet, token, buying, amount.value, (estimate.got * (10_000n - SLIPPAGE_BPS)) / 10_000n),
        `${buying ? 'Bought' : 'Sold'}. It is in your wallet.`)
      : await run('Placing your offer…', () => submit(wallet, [offerOperation(token, buying, amount.value, price.value)]),
        'Your offer is on the exchange. Any part that matched has traded already.')
    if (sent) setAmount('')
  }

  return (
    <section className="panel order" aria-labelledby="trade-title">
      <h2 id="trade-title">Trade now</h2>
      <div className="tabs" role="group" aria-label="Buy or sell">
        <button type="button" aria-pressed={buying} onClick={() => choose(() => setBuying(true))}>Buy</button>
        <button type="button" aria-pressed={!buying} onClick={() => choose(() => setBuying(false))}>Sell</button>
      </div>
      <div className="tabs" role="group" aria-label="Price">
        <button type="button" aria-pressed={atOnce} onClick={() => choose(() => setAtOnce(true))}>Best price</button>
        <button type="button" aria-pressed={!atOnce} onClick={() => choose(() => setAtOnce(false))}>My price</button>
      </div>
      <form onSubmit={submitTrade}>
        <label htmlFor="trade-amount">{inCash ? 'USDC to spend' : `${asset.code} to ${buying ? 'buy' : 'sell'}`}</label>
        <input id="trade-amount" inputMode="decimal" autoComplete="off" placeholder="0.00" value={amountText}
          aria-invalid={Boolean(problem)} aria-describedby="trade-problem" onChange={(e) => setAmount(e.target.value)} />
        {!atOnce && (
          <>
            <label htmlFor="trade-price">Price for each, in USDC</label>
            <input id="trade-price" inputMode="decimal" autoComplete="off" value={priceText}
              placeholder={quote ? format(quote.value, 4) : '0.00'} onChange={(e) => setPrice(e.target.value)} />
          </>
        )}
        <p id="trade-problem" className="problem">{problem}</p>
        {estimate?.filled && !problem && (
          <p className="summary">
            You get about <strong>{buying ? `${format(estimate.got)} ${asset.code}` : money(estimate.got)}</strong>.
            If it comes out more than 0.5% worse, nothing trades.
          </p>
        )}
        {!atOnce && buying && cost > 0n && !problem && <p className="summary">You set aside up to {money(cost)}.</p>}
        <button className="primary" disabled={busy || !ready}>{buying ? 'Buy' : 'Sell'} {asset.code}</button>
        {!wallet && <p className="note">Start a practice wallet first. It takes about 30 seconds.</p>}
      </form>
    </section>
  )
}

/** The account's open offers, for one asset or all of them. */
export function Offers({ code, account, wallet, busy, run }) {
  if (!wallet) return null
  const mine = (account?.offers ?? []).filter((o) => !code || o.asset.code === code)
  const cancel = (offer) => run('Cancelling your offer…', () => submit(wallet, [cancelOperation(offer)]), 'Your offer is cancelled.')
  return (
    <section className="panel orders" aria-labelledby="offers-title">
      <h2 id="offers-title">Your open offers</h2>
      {!account && <p className="note">Loading…</p>}
      {account && mine.length === 0 && <p className="note">None. An offer at your own price waits here until someone takes it.</p>}
      <ul>
        {mine.map((offer) => (
          <li key={offer.id}>
            <article>
              <h3>{offer.side === 'buy' ? 'Buying' : 'Selling'} {offer.asset.code}</h3>
              <p>{format(offer.amount)} left, at {money(offer.each, 4)} each.</p>
              <button disabled={busy} onClick={() => cancel(offer)}>Cancel offer</button>
            </article>
          </li>
        ))}
      </ul>
    </section>
  )
}
