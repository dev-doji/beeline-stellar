import { useState } from 'react'
import { UNIT, assetOf, decimal, format, offerOperation, quote as quoteFor, submit, toUnits, tradeNow } from '../../shared/testnet.js'
import { money } from './Markets.jsx'
import { Offers, OrderBook } from './Trade.jsx'
import { market } from './useMarket.js'
import { Icon } from './ui.jsx'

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

/** Buying and selling the chosen asset against test dollars. */
export function QuickTrade({ asset, buying, setBuying, ...shared }) {
  const { state, account, wallet, busy, getApproved } = shared
  const [atOnce, setAtOnce] = useState(true)
  const [list, setList] = useState('book')
  const quote = state?.quotes[asset.code]
  const held = account?.assets[asset.code]
  const mine = (account?.offers ?? []).filter((o) => o.asset.code === asset.code).length
  const tab = (on, label, pick) => <button type="button" aria-pressed={on} onClick={pick}>{label}</button>

  return (
    <section className="panel quick" id="quick-trade" aria-labelledby="quick-title">
      <h2 id="quick-title">Quick trade</h2>
      <label className="sr" htmlFor="quick-asset">Asset</label>
      <select id="quick-asset" value={asset.code} onChange={(e) => { window.location.hash = `#/asset/${e.target.value}` }}>
        {market.assets.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
      </select>
      <div className="tabs" role="group" aria-label="Direction">
        {tab(buying, 'Buy', () => setBuying(true))}
        {tab(!buying, 'Sell', () => setBuying(false))}
      </div>
      <div className="tabs" role="group" aria-label="How to trade">
        {tab(atOnce, 'Best price', () => setAtOnce(true))}
        {tab(!atOnce, 'My price', () => setAtOnce(false))}
      </div>

      {wallet && account && account.usdc > 0n && !held?.approved && (
        <div className="approve">
          <p className="note">Only approved accounts can hold {asset.code}. On testnet approval is free.</p>
          <button className="primary" disabled={busy} onClick={() => getApproved(asset)}>Get approved</button>
        </div>
      )}

      <TradeForm key={`${asset.code}-${buying}-${atOnce}`} asset={asset} quote={quote} buying={buying} atOnce={atOnce}
        swap={() => setBuying(!buying)} {...shared} />

      <div className="switch" role="group" aria-label="Offers to show">
        {tab(list === 'book', 'Order book', () => setList('book'))}
        {tab(list === 'mine', `My offers${mine ? ` (${mine})` : ''}`, () => setList('mine'))}
      </div>
      {list === 'book' ? <OrderBook quote={quote} /> : wallet ? <Offers code={asset.code} {...shared} /> : <p className="note">Connect your wallet to see your offers.</p>}
    </section>
  )
}

function TradeForm({ asset, quote, buying, atOnce, swap, account, wallet, busy, run }) {
  const [amountText, setAmount] = useState('')
  const [priceText, setPrice] = useState('')
  const held = account?.assets[asset.code]

  const amount = read(amountText)
  const price = read(priceText)
  // At once, a buyer says how much USDC to spend. Everything else is counted in units.
  const inCash = atOnce && buying
  const unit = inCash ? 'USDC' : asset.code
  const cost = !atOnce && buying ? (amount.value * price.value) / UNIT : 0n
  const have = buying ? account?.usdc : held?.units
  const needed = !atOnce && buying ? cost : amount.value
  const short = account && needed > (have ?? 0n)
  const estimate = atOnce && quote && amount.value > 0n ? quoteFor(quote.book, buying, amount.value) : null

  let problem = amount.problem || (atOnce ? '' : price.problem)
  if (!problem && short) problem = `You have ${format(have ?? 0n)} ${buying ? 'USDC' : asset.code}.`
  if (!problem && estimate && !estimate.filled) problem = 'There are not enough offers for that amount.'
  const ready = wallet && held?.approved && amount.value > 0n && (atOnce ? estimate?.filled : price.value > 0n) && !problem

  // The most this account can put in: all of its cash or units, at its own price if it set one.
  const most = !account ? 0n : !atOnce && buying ? (price.value > 0n ? (account.usdc * UNIT) / price.value : 0n) : (have ?? 0n)
  const worth = quote?.value !== undefined && !inCash && amount.value > 0n ? (amount.value * quote.value) / UNIT : undefined

  let receive = '0.00'
  if (atOnce && estimate?.filled) receive = format(estimate.got, buying ? 4 : 2)
  if (!atOnce) receive = buying ? format(amount.value) : format((amount.value * price.value) / UNIT)
  const receiveUnit = buying ? asset.code : 'USDC'

  const submitTrade = async (event) => {
    event.preventDefault()
    const token = assetOf(market, asset.code)
    const sent = atOnce
      ? await run(`${buying ? 'Buying' : 'Selling'}…`, () => tradeNow(wallet, token, buying, amount.value, (estimate.got * (10_000n - SLIPPAGE_BPS)) / 10_000n),
        `${buying ? 'Bought' : 'Sold'}. It is in your wallet.`)
      : await run('Placing your offer…', () => submit(wallet, [offerOperation(token, buying, amount.value, price.value)]),
        'Your offer is on the exchange. Any part that matched has traded already.')
    if (sent) setAmount('')
  }

  return (
    <form className="trade" onSubmit={submitTrade}>
      <div className="box">
        <div className="head">
          <label htmlFor="trade-amount">{inCash ? 'USDC to spend' : `${asset.code} to ${buying ? 'buy' : 'sell'}`}</label>
          <button type="button" className="chip" disabled={most === 0n}
            onClick={() => setAmount(decimal(most).replace(/\.?0+$/, ''))}>Max</button>
        </div>
        <div className="amount">
          <input id="trade-amount" inputMode="decimal" autoComplete="off" placeholder="0.00" value={amountText}
            aria-invalid={Boolean(problem)} aria-describedby="trade-problem" onChange={(e) => setAmount(e.target.value)} />
          <span>{unit}</span>
          <button type="button" className="swap" onClick={swap} aria-label={buying ? 'Switch to selling' : 'Switch to buying'}>
            <Icon name="swap" />
          </button>
        </div>
        <p className="note">{worth !== undefined ? `About ${money(worth)} at the published value` : have !== undefined ? `You have ${format(have)} ${buying ? 'USDC' : asset.code}` : ' '}</p>
        {!atOnce && (
          <>
            <label htmlFor="trade-price">Price for each, in USDC</label>
            <input id="trade-price" className="price" inputMode="decimal" autoComplete="off" value={priceText}
              placeholder={quote?.value !== undefined ? format(quote.value, 4) : '0.00'} onChange={(e) => setPrice(e.target.value)} />
          </>
        )}
        <p className="foot">
          <span id="trade-problem" className={problem ? 'problem' : 'note'}>
            {problem || (atOnce ? 'If it comes out more than 0.5% worse, nothing trades.' : 'What does not match waits on the exchange.')}
          </span>
        </p>
      </div>
      <div className="receive">
        <div>
          <p className="label">{atOnce ? 'You receive about' : buying ? 'You get, when filled' : 'You receive, when filled'}</p>
          <p className="total">{receive} <span>{receiveUnit}</span></p>
          {!atOnce && buying && cost > 0n && <p className="note">You set aside up to {money(cost)}.</p>}
        </div>
        <div>
          <button className="primary large" disabled={busy || !ready}>{buying ? 'Buy' : 'Sell'} {asset.code} <Icon name="up" /></button>
          {!wallet && <p className="note">Connect your wallet first.</p>}
        </div>
      </div>
    </form>
  )
}
