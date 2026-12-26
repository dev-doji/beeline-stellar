import { useState } from 'react'
import {
  UNIT, assetOf, decimal, format, offerOperation, quote as quoteFor, submit, toUnits, tradeNow
} from '../../shared/testnet.js'
import { REAL } from './assets.js'
import { ExitRound } from './ExitRound.jsx'
import { Insights } from './Insights.jsx'
import { money } from './Markets.jsx'
import { StartBox } from './StartBox.jsx'
import { Offers, OrderBook } from './Trade.jsx'
import { market } from './useMarket.js'
import { Coin } from './ui.jsx'
import { approve } from './wallet.js'

/** How much worse than the quoted result an instant trade may come out before it is refused. */
const SLIPPAGE_BPS = 50n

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

/** One fund: what it is, and a way to buy or sell it. */
export function TradeView({ asset, tab, ...shared }) {
  const { state, account } = shared
  const { title, about } = REAL[asset.code]
  const [view, setView] = useState('buy')
  const quote = state?.quotes[asset.code]
  const held = account?.assets[asset.code]
  const isFund = asset.contract === market.fund
  const value = held && quote?.value !== undefined ? (held.units * quote.value) / UNIT : undefined

  if (isFund && tab === 'exit') return <ExitRound asset={asset} title={title} {...shared} />

  const option = (key, label) => <button type="button" aria-pressed={view === key} onClick={() => setView(key)}>{label}</button>
  return (
    <div className="view">
      <header className="hero">
        <Coin code={asset.code} />
        <div>
          <h1>{title}</h1>
          <p className="note">{about}</p>
        </div>
        <div className="end">
          <p className="big">{money(quote?.value, 2)}</p>
          <p className="note">{held?.units ? `You have ${money(value)}` : 'for one unit'}</p>
        </div>
      </header>

      <StartBox {...shared} />

      <div className="switch wide" role="group" aria-label="What to do">
        {option('buy', 'Buy')}{option('sell', 'Sell')}{option('about', 'How it has done')}
      </div>

      {view === 'about' ? <Insights code={asset.code} />
        : <TradeForm key={view} asset={asset} title={title} quote={quote} buying={view === 'buy'} isFund={isFund} {...shared} />}
    </div>
  )
}

function TradeForm({ asset, title, quote, buying, isFund, account, wallet, busy, run, start }) {
  const [amountText, setAmount] = useState('')
  const [priceText, setPrice] = useState('')
  const [ownPrice, setOwnPrice] = useState(false)
  const [review, setReview] = useState(false)
  const held = account?.assets[asset.code]
  const change = (setter) => (value) => { setter(value); setReview(false) }

  const amount = read(amountText)
  const price = read(priceText)
  // Buying at today's price starts from dollars. Everything else is counted in units.
  const inCash = !ownPrice && buying
  const cost = ownPrice && buying ? (amount.value * price.value) / UNIT : 0n
  const have = buying ? account?.usdc : held?.units
  const needed = ownPrice && buying ? cost : amount.value
  const offersIn = quote && !quote.loading
  const estimate = !ownPrice && offersIn && amount.value > 0n ? quoteFor(quote.book, buying, amount.value) : null

  let problem = amount.problem || (ownPrice ? price.problem : '')
  if (!problem && account && needed > (have ?? 0n)) {
    problem = buying ? `You have ${money(have ?? 0n)} to spend.` : `You have ${format(have ?? 0n)} units to sell.`
  }
  if (!problem && estimate && !estimate.filled) problem = 'Nobody is offering that much right now. Try a smaller amount.'
  const complete = amount.value > 0n && !problem && (ownPrice ? price.value > 0n : estimate?.filled)

  // What changes hands, in units and dollars, whichever way it was entered.
  const units = ownPrice || !buying ? amount.value : estimate?.got ?? 0n
  const dollars = ownPrice ? (amount.value * price.value) / UNIT : buying ? amount.value : estimate?.got ?? 0n
  const each = ownPrice ? price.value : units > 0n ? (dollars * UNIT) / units : 0n
  const least = estimate ? (estimate.got * (10_000n - SLIPPAGE_BPS)) / 10_000n : 0n

  const plain = (value) => decimal(value).replace(/\.?0+$/, '')
  const quick = buying
    ? (inCash ? [50n, 100n, 500n].map((d) => [`$${d}`, d * UNIT]) : [])
    : [['A quarter', (have ?? 0n) / 4n], ['Half', (have ?? 0n) / 2n], ['All', have ?? 0n]]

  const confirm = async () => {
    const token = assetOf(market, asset.code)
    const doing = buying ? 'Buying' : 'Selling'
    const done = await run(ownPrice ? 'Saving your price…' : `${doing} ${title}…`, async (report) => {
      if (!held?.approved) {
        await approve(wallet, asset, report)
        report(`${doing} ${title}…`)
      }
      return ownPrice
        ? submit(wallet, [offerOperation(token, buying, amount.value, price.value)])
        : tradeNow(wallet, token, buying, amount.value, least)
    }, ownPrice ? 'Saved. It goes through when someone agrees to your price.'
      : buying ? `Done. You bought about ${format(units)} units of ${title} for ${money(dollars)}.`
        : `Done. You sold ${format(units)} units of ${title} for about ${money(dollars)}.`)
    setReview(false)
    if (done) setAmount('')
  }

  return (
    <>
      <form className="trade" onSubmit={(e) => { e.preventDefault(); if (complete) setReview(true) }}>
        <div className="box">
          <label className="ask" htmlFor="trade-amount">
            {inCash ? 'How much do you want to spend?' : `How many units do you want to ${buying ? 'buy' : 'sell'}?`}
          </label>
          <div className="amount">
            {inCash && <span className="sign" aria-hidden="true">$</span>}
            <input id="trade-amount" inputMode="decimal" autoComplete="off" placeholder="0" value={amountText}
              aria-invalid={Boolean(problem)} aria-describedby="trade-problem" onChange={(e) => change(setAmount)(e.target.value)} />
            {!inCash && <span>units</span>}
          </div>
          <div className="quick">
            {quick.map(([label, value]) => (
              <button key={label} type="button" disabled={value === 0n} onClick={() => change(setAmount)(plain(value))}>{label}</button>
            ))}
          </div>
          {ownPrice && (
            <>
              <label className="ask second" htmlFor="trade-price">What price for each unit, in dollars?</label>
              <input id="trade-price" className="price" inputMode="decimal" autoComplete="off" value={priceText}
                placeholder={quote?.value !== undefined ? format(quote.value, 2) : '0.00'} onChange={(e) => change(setPrice)(e.target.value)} />
            </>
          )}
          <p id="trade-problem" className={problem ? 'problem' : 'note'} role={problem ? 'alert' : undefined}>
            {problem || (have !== undefined ? `You have ${buying ? `${money(have)} in cash` : `${format(have)} units`}` : ' ')}
          </p>
        </div>

        {complete && (
          <dl className="box review" aria-live="polite">
            <div><dt>You {buying ? 'pay' : 'give'}</dt><dd>{buying ? money(dollars) : `${format(units)} units`}</dd></div>
            <div><dt>You get{ownPrice ? '' : ' about'}</dt><dd className="strong">{buying ? `${format(units, 4)} units` : money(dollars)}</dd></div>
            <div><dt>Price for each</dt><dd>{money(each, 2)}{quote?.value !== undefined && <span className="note"> · value {money(quote.value, 2)}</span>}</dd></div>
            <div><dt>When</dt><dd>{ownPrice ? 'When someone agrees to your price' : 'Now, in a few seconds'}</dd></div>
          </dl>
        )}

        {!wallet ? (
          <button type="button" className="primary large full" disabled={busy} onClick={start}>{busy ? 'One moment…' : `Start free to ${buying ? 'buy' : 'sell'}`}</button>
        ) : review && complete ? (
          <div className="confirm" role="group" aria-label="Confirm">
            <button type="button" className="primary large" disabled={busy} onClick={confirm}>
              {busy ? 'One moment…' : ownPrice ? 'Yes, save my price' : `Yes, ${buying ? 'buy' : 'sell'} now`}
            </button>
            <button type="button" className="large" disabled={busy} onClick={() => setReview(false)}>Go back</button>
          </div>
        ) : (
          <button className="primary large full" disabled={busy || !complete}>{buying ? 'Buy' : 'Sell'} {title}</button>
        )}
        {review && complete && !ownPrice && <p className="note">If the price gets more than 0.5% worse before it goes through, nothing happens and you keep your {buying ? 'money' : 'units'}.</p>}
      </form>

      {!buying && isFund && (
        <p className="note">
          Is everyone trying to sell at once? <a href={`#/asset/${asset.code}/exit`}>Join an exit round</a> and all sellers get the same price.
        </p>
      )}

      <details className="more-info">
        <summary>More options</summary>
        <div className="panel">
          <label className="toggle">
            <input type="checkbox" checked={ownPrice} onChange={(e) => { change(setOwnPrice)(e.target.checked); setAmount('') }} />
            Set my own price and wait for someone to agree
          </label>
          <h3>Offers from other people</h3>
          <OrderBook quote={quote} />
          {wallet && <Offers code={asset.code} account={account} wallet={wallet} busy={busy} run={run} />}
        </div>
      </details>
    </>
  )
}
