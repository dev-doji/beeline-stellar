import { useState } from 'react'
import {
  UNIT, assetOf, contractLink, decimal, format, offerOperation, quote as quoteFor, submit, toUnits, tradeNow
} from '../../shared/testnet.js'
import { HOLDINGS } from './assets.js'
import { Insights } from './Insights.jsx'
import { money } from './Markets.jsx'
import { OrderForm } from './OrderForm.jsx'
import { Orders } from './Orders.jsx'
import { RoundPanel } from './RoundPanel.jsx'
import { Offers, OrderBook } from './Trade.jsx'
import { market } from './useMarket.js'
import { Coin, Icon } from './ui.jsx'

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

/** The dashboard: one asset, the ways to trade it, and the form for the chosen way. */
export function TradeView({ asset, tab, ...shared }) {
  const { state, account, wallet, busy, getApproved, connect, getMoney } = shared
  const broke = Boolean(account && account.usdc === 0n)
  const [buying, setBuying] = useState(true)
  const [atOnce, setAtOnce] = useState(true)
  const [list, setList] = useState('book')
  const [trading, setTrading] = useState(false)
  const quote = state?.quotes[asset.code]
  const held = account?.assets[asset.code]
  const isFund = asset.contract === market.fund
  const exit = isFund && tab === 'exit'
  const about = !exit && !trading
  const aboutLabel = HOLDINGS[asset.code] || asset.kind === 'index' ? 'What’s inside' : 'Performance'
  const value = held && quote?.value !== undefined ? (held.units * quote.value) / UNIT : undefined

  const pick = (next) => {
    setAtOnce(next)
    setTrading(true)
    if (exit) window.location.hash = `#/asset/${asset.code}`
  }
  const side = (next) => {
    setBuying(next)
    setTrading(true)
    if (exit) window.location.hash = `#/asset/${asset.code}`
  }
  const way = (key, title, note, onClick, disabled) => (
    <button type="button" className="way" aria-pressed={key} disabled={disabled} onClick={onClick}>
      <strong>{title}</strong><small>{note}</small>
      {key && <span className="tick"><Icon name="check" /></span>}
    </button>
  )
  const mine = (account?.offers ?? []).filter((o) => o.asset.code === asset.code).length

  return (
    <div className="view">
      <header className="hero">
        <Coin code={asset.code} />
        <div>
          <h1>{asset.code}</h1>
          <p className="note">{asset.name} · {money(quote?.value, 4)} stand-in value</p>
        </div>
        <div className="end">
          <p className="big">{held ? format(held.units) : '—'}</p>
          <p className="note">{money(value)}</p>
        </div>
      </header>

      {(!wallet || broke) && (
        <section className="box approve start">
          <div>
            <h2>{wallet ? 'Get free test money' : 'Start here'}</h2>
            <p>
              {wallet
                ? 'Free test dollars and some of the treasury fund. Your wallet asks you to approve twice.'
                : 'Connect a Stellar wallet set to Testnet, then get free test money. No real money is used.'}
            </p>
          </div>
          <button className="primary large" disabled={busy} onClick={wallet ? getMoney : connect}>
            {wallet ? 'Get test money' : 'Connect wallet'}
          </button>
        </section>
      )}

      <div className="bar">
        <button className={!exit && !about && buying ? 'primary' : ''} aria-pressed={!exit && !about && buying} onClick={() => side(true)}>Buy <Icon name="up" /></button>
        <button className={!exit && !about && !buying ? 'primary' : ''} aria-pressed={!exit && !about && !buying} onClick={() => side(false)}>Sell <Icon name="down" /></button>
        <a className="round-button" href={contractLink(asset.contract)} target="_blank" rel="noreferrer" aria-label={`${asset.code} on Stellar Expert`}>
          <Icon name="info" />
        </a>
      </div>

      <div className="switch" role="group" aria-label="View">
        <button type="button" aria-pressed={about} onClick={() => { setTrading(false); if (exit) window.location.hash = `#/asset/${asset.code}` }}>{aboutLabel}</button>
        <button type="button" aria-pressed={!about} onClick={() => setTrading(true)}>Trade</button>
      </div>

      {about ? <Insights code={asset.code} shared={shared} /> : (
        <>
      <h2 className="label">Choose how to trade</h2>
      <div className="ways" role="group" aria-label="How to trade">
        {way(!exit && atOnce, 'Best price', 'Trade at once', () => pick(true))}
        {way(!exit && !atOnce, 'My price', 'Leave an offer', () => pick(false))}
        {way(exit, 'Exit round', isFund ? 'One price for all' : 'Funds only', () => { window.location.hash = `#/asset/${asset.code}/exit` }, !isFund)}
      </div>

      {wallet && account && !broke && !held?.approved && !(about && asset.kind === 'index') && (
        <section className="box approve">
          <p>Only approved accounts can hold {asset.code}, as with regulated tokens. On testnet approval is free and instant.</p>
          <button className="primary" disabled={busy} onClick={() => getApproved(asset)}>Get approved</button>
        </section>
      )}

      {exit ? (
        <>
          <section className="box">
            <h2>How to try an exit</h2>
            <ol className="steps">
              <li>If the round says “Closed”, press “Settle round” to start a new one.</li>
              <li>Place a sell order below.</li>
              <li>Press “Add a test buyer”, so there is someone on the other side.</li>
              <li>When the countdown ends (up to 5 minutes), press “Settle round”.</li>
              <li>Press “Collect” on your order to receive your USDC.</li>
            </ol>
          </section>
          {state?.round ? <RoundPanel {...shared} /> : <section className="panel">Loading the round…</section>}
          <OrderForm {...shared} />
          {state?.round && <Orders {...shared} />}
        </>
      ) : (
        <>
          <TradeForm key={`${buying}-${atOnce}`} asset={asset} quote={quote} buying={buying} atOnce={atOnce}
            swap={() => setBuying(!buying)} {...shared} />
          <section className="box">
            <div className="switch" role="group" aria-label="Offers to show">
              <button type="button" aria-pressed={list === 'book'} onClick={() => setList('book')}>Order book</button>
              <button type="button" aria-pressed={list === 'mine'} onClick={() => setList('mine')}>My offers{mine ? ` (${mine})` : ''}</button>
            </div>
            {list === 'book' ? <OrderBook quote={quote} /> : wallet ? <Offers code={asset.code} {...shared} /> : <p className="note">Connect your wallet to see your offers.</p>}
          </section>
        </>
      )}
        </>
      )}
    </div>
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
  const offersIn = quote && !quote.loading
  const estimate = atOnce && offersIn && amount.value > 0n ? quoteFor(quote.book, buying, amount.value) : null

  let problem = amount.problem || (atOnce ? '' : price.problem)
  if (!problem && short) problem = `You have ${format(have ?? 0n)} ${buying ? 'USDC' : asset.code}.`
  if (!problem && atOnce && !offersIn && amount.value > 0n) problem = 'Still loading the offers…'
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
