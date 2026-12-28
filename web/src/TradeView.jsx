import { useState } from 'react'
import {
  UNIT, assetOf, decimal, format, offerOperation, quote as quoteFor, submit, toUnits, tradeNow
} from '../../shared/testnet.js'
import { REAL, titleOf } from './assets.js'
import { BorrowBox } from './Borrow.jsx'
import { useLocal } from './currency.js'
import { weeklyOf, yearChange } from './fund-history.js'
import { listed } from './Listings.jsx'
import { money } from './Markets.jsx'
import { usMarketOpen } from './market-hours.js'
import { Field, Pill, PriceChart, Tabs, signed, trim } from './parts.jsx'
import { RealFunds } from './RealFunds.jsx'
import { clock } from './SaleCard.jsx'
import { planSale, queueSale, roundBusy } from './sale.js'
import { StartBox } from './StartBox.jsx'
import { Offers, OrderBook } from './Trade.jsx'
import { transfer } from './transfer.js'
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

const plain = (value) => trim(decimal(value))

/** One fund's page: what you have, its price and history, and what you can do with it. */
export function TradeView({ asset, tab, ...shared }) {
  const { state, account } = shared
  const { title, about, name, ticker } = REAL[asset.code]
  const [view, setView] = useState(tab === 'exit' ? 'sell' : 'buy') // old exit round links come here
  const [share, setShare] = useState(3500n)
  const local = useLocal()
  const quote = state?.quotes[asset.code]
  const units = account?.assets[asset.code]?.units ?? 0n
  const value = quote?.value !== undefined ? (units * quote.value) / UNIT : undefined
  const change = yearChange(asset.code)
  const title2 = titleOf(asset.code)

  return (
    <div className="asset">
      <a className="back" href="#/">‹ All stocks</a>
      <div className="asset-grid">
        <div className="asset-main">
          <section className="balance" aria-label="What you have">
            <div>
              <p className="ask">{title2} balance</p>
              <p className="huge">{money(value ?? 0n)}</p>
              <p className="note">{format(units)} units{value > 0n && local(value) ? ` · ${local(value)}` : ''}</p>
            </div>
            <Coin code={asset.code} />
          </section>

          <section className="price-part" aria-label="Price">
            <p className="ask">{title2} price</p>
            <p className="price-now"><strong>{money(quote?.value)}</strong> <span className={change >= 0 ? 'up' : 'down'}>{signed(change)} in a year</span></p>
            <p className="note">Price on the test market now{local(quote?.value) ? ` · ${local(quote.value)}` : ''} · {usMarketOpen() ? 'US market open' : 'US market closed'}</p>
            <PriceChart key={asset.code} points={weeklyOf(asset.code)} name={ticker}
              caption={`Weekly closing prices of the real ${name} (${ticker}), from Twelve Data. Past prices do not tell you future ones.`} />
          </section>

          <section className="panel" aria-labelledby="about-title">
            <h2 id="about-title">About {title}</h2>
            <p>{about}</p>
            <p>What you trade here is {asset.code}, a test copy on Stellar's test network. It is not a share of the fund.</p>
            <p className="note">An investment can lose value.</p>
          </section>

          <section className="panel" aria-labelledby="info-title">
            <h2 id="info-title">Asset info</h2>
            <dl className="rows">
              <div><dt>Token</dt><dd>{asset.code}</dd></div>
              <div><dt>Network</dt><dd>Stellar test network</dd></div>
              <div><dt>Public record</dt><dd><a href={`https://stellar.expert/explorer/testnet/asset/${asset.code}-${assetOf(market, asset.code).issuer}`} target="_blank" rel="noreferrer">View token</a></dd></div>
            </dl>
            <details className="fold">
              <summary>What you're buying</summary>
              <p>A token on Stellar that stands in for {name}. Buying and selling happen on Stellar's own exchange, against other people's offers.</p>
            </details>
            <details className="fold">
              <summary>Risks</summary>
              <p>The price can fall. Buyers may not take a large sale at once. A loan against this fund can be closed if the price falls far enough. Nothing here has been audited.</p>
            </details>
            <details className="fold">
              <summary>The real token on mainnet</summary>
              <RealFunds only={asset.code} />
            </details>
          </section>
        </div>

        <div className="asset-side">
          <StartBox {...shared} />
          <section className="panel trade-card" aria-label={`Trade ${title}`}>
            <Tabs value={view} onChange={setView} />
            {(view === 'buy' || view === 'sell') && <TradeForm key={view} asset={asset} title={title} quote={quote} buying={view === 'buy'} {...shared} />}
            {view === 'transfer' && <TransferForm asset={asset} title={title} {...shared} />}
            {view === 'borrow' && (
              <>
                <BorrowBox {...shared} code={asset.code} share={share} setShare={setShare} />
                <p className="note">Repay and see your loans on the <a href="#/borrow">Borrow page</a>.</p>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

/** Hand units to another person. */
function TransferForm({ asset, title, account, wallet, busy, run }) {
  const [amountText, setAmount] = useState('')
  const [to, setTo] = useState('')
  const [sure, setSure] = useState(false)
  const [copied, setCopied] = useState(false)
  const amount = read(amountText)
  const free = (account?.assets[asset.code]?.units ?? 0n) - listed(account, asset.code)
  const address = to.trim()
  const problem = amount.problem || (account && amount.value > free ? `You have ${format(free)} units free to send.` : '')
  const ready = wallet && amount.value > 0n && !problem && address.length === 56

  const send = (event) => {
    event.preventDefault()
    if (!ready || !sure) return
    run(`Sending ${title}…`, () => transfer(wallet, asset.code, amount.value, address), `Done. ${format(amount.value)} units of ${title} were sent.`)
      .then((ok) => {
        if (!ok) return
        setAmount('')
        setTo('')
        setSure(false)
      })
  }

  return (
    <form className="trade-box" onSubmit={send}>
      <Field id="send-amount" label="You send" value={amountText} onChange={setAmount} token={<Pill coin={<Coin code={asset.code} />} label={title} />}
        hint={`Available: ${format(free > 0n ? free : 0n)} units`} onMax={free > 0n ? () => setAmount(plain(free)) : undefined} />
      <div className="well">
        <label className="ask" htmlFor="send-to">To this Stellar address</label>
        <input id="send-to" className="address-input" autoComplete="off" spellCheck="false" placeholder="G…" value={to}
          onChange={(e) => { setTo(e.target.value); setSure(false) }} />
      </div>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <label className="agree">
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />
        <span>I checked the address. A transfer cannot be undone.</span>
      </label>
      <button type="submit" className="primary large full" disabled={busy || !ready || !sure}>
        {!wallet ? 'Start free first' : !amount.value ? 'Enter amount' : address.length !== 56 ? 'Enter an address' : !sure ? 'Tick the box' : 'Transfer'}
      </button>
      {wallet && (
        <p className="note">
          Receiving instead? Your address is <span className="address">{wallet.address}</span>{' '}
          <button type="button" className="link" onClick={() => navigator.clipboard.writeText(wallet.address).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy'}</button>
        </p>
      )}
    </form>
  )
}

function TradeForm({ asset, title, quote, buying, state, account, wallet, now, busy, run, start }) {
  const [amountText, setAmount] = useState('')
  const [priceText, setPrice] = useState('')
  const [ownPrice, setOwnPrice] = useState(false)
  const [review, setReview] = useState(false)
  const local = useLocal()
  const held = account?.assets[asset.code]
  const change = (setter) => (value) => { setter(value); setReview(false) }

  const amount = read(amountText)
  const price = read(priceText)
  // Buying at today's price starts from dollars. Everything else is counted in units.
  const inCash = !ownPrice && buying
  const cost = ownPrice && buying ? (amount.value * price.value) / UNIT : 0n
  // Units put up for sale on the Market page cannot be sold a second time.
  const spare = (held?.units ?? 0n) - listed(account, asset.code)
  const have = buying ? account?.usdc : held && (spare > 0n ? spare : 0n)
  const needed = ownPrice && buying ? cost : amount.value
  const offersIn = quote && !quote.loading
  const estimate = buying && !ownPrice && offersIn && amount.value > 0n ? quoteFor(quote.book, true, amount.value) : null
  // Selling: the app chooses how.
  const sale = !buying && !ownPrice ? planSale({ state, asset, units: amount.value }) : null

  let problem = amount.problem || (ownPrice ? price.problem : '')
  if (!problem && account && needed > (have ?? 0n)) {
    problem = buying ? `You have ${money(have ?? 0n)} to spend.` : `You have ${format(have ?? 0n)} units free to sell.`
  }
  if (!problem && estimate && !estimate.filled) problem = 'Nobody is offering that much right now. Try a smaller amount.'
  const complete = amount.value > 0n && !problem && (ownPrice ? price.value > 0n : buying ? estimate?.filled : Boolean(sale))

  // What changes hands, in units and dollars, whichever way it was entered.
  const units = ownPrice || !buying ? amount.value : estimate?.got ?? 0n
  const dollars = ownPrice ? (amount.value * price.value) / UNIT : buying ? amount.value : sale?.dollars ?? 0n
  const each = ownPrice ? price.value : units > 0n ? (dollars * UNIT) / units : 0n
  const way = ownPrice ? 'offer' : buying ? 'now' : sale?.way
  const waitLeft = state?.round && now < Number(state.round.closes) && roundBusy(state.round) ? clock(Number(state.round.closes) - now) : null

  const confirm = async () => {
    const token = assetOf(market, asset.code)
    const doing = buying ? 'Buying' : 'Selling'
    const done = await run(`${ownPrice ? 'Saving your price' : `${doing} ${title}`}…`, async (report) => {
      if (!held?.approved) {
        await approve(wallet, asset, report)
        report(`${doing} ${title}…`)
      }
      if (ownPrice) return submit(wallet, [offerOperation(token, buying, amount.value, price.value)])
      if (buying) return tradeNow(wallet, token, true, amount.value, (estimate.got * (10_000n - SLIPPAGE_BPS)) / 10_000n)
      if (sale.way === 'now') return tradeNow(wallet, token, false, amount.value, sale.least)
      if (sale.way === 'queue') return queueSale({ wallet, state, account, units: amount.value, now })
      // Sells what buyers will take at this price or better, and leaves the rest waiting for them.
      return submit(wallet, [offerOperation(token, false, amount.value, sale.each)])
    }, way === 'offer' ? 'Saved. It goes through when someone agrees to your price.'
      : way === 'queue' ? 'Your sale has started. You can watch it at the top of the page.'
        : way === 'wait' ? 'Your sale is placed. Anything buyers have not taken yet waits for them, and you can cancel it below.'
          : buying ? `Done. You bought about ${format(units)} units of ${title} for ${money(dollars)}.`
            : `Done. You sold ${format(units)} units of ${title} for about ${money(dollars)}.`)
    setReview(false)
    if (done) setAmount('')
  }

  const when = way === 'offer' ? 'When someone agrees to your price'
    : way === 'queue' ? (waitLeft ? `In about ${waitLeft}` : 'Within 8 minutes')
      : way === 'wait' ? 'As buyers come' : 'Now, in a few seconds'
  const cash = <Pill coin={<Coin code="USDC" />} label="USDC" />
  const fund = <Pill coin={<Coin code={asset.code} />} label={title} />
  // MAX spends everything, down to the cent.
  const max = have > 0n && (buying ? inCash : true) ? () => change(setAmount)(plain(buying ? have - (have % 100_000n) : have)) : undefined
  const available = buying ? `Available: ${money(have ?? 0n)}` : `Available: ${format(have ?? 0n)} units`
  const receive = !complete ? '' : buying ? format(units, 4) : format(dollars)

  return (
    <>
      <form className="trade-box" onSubmit={(e) => { e.preventDefault(); if (complete) setReview(true) }}>
        <Field id="trade-amount" label={buying && !ownPrice ? 'You pay' : buying ? 'Units you want' : 'You sell'} sign={inCash}
          value={amountText} onChange={change(setAmount)} token={inCash ? cash : fund} hint={available} onMax={max} />
        {ownPrice && (
          <Field id="trade-price" label="Your price for each unit" sign value={priceText} onChange={change(setPrice)} token={cash}
            hint={`Market value: ${money(quote?.value)}`} />
        )}
        {!(ownPrice && buying) && (
          <Field id="trade-receive" label={way === 'offer' ? 'You receive' : 'You receive about'} sign={!buying} value={receive}
            token={buying ? fund : cash} hint={complete && !buying && local(dollars) ? local(dollars) : ''} />
        )}
        {problem && <p className="problem" role="alert">{problem}</p>}

        {complete && (
          <dl className="rows" aria-live="polite">
            {way !== 'queue' && way !== 'wait' && <div><dt>Price for each</dt><dd>{money(each)}</dd></div>}
            {(way === 'queue' || way === 'wait') && <div><dt>{way === 'queue' ? 'For what sells, at least' : 'At a price of at least'}</dt><dd>{money(way === 'queue' ? sale.least : sale.each)}</dd></div>}
            {ownPrice && buying && <div><dt>You pay if it goes through</dt><dd>{money(dollars)}</dd></div>}
            <div><dt>When</dt><dd>{when}</dd></div>
          </dl>
        )}
        {complete && way === 'queue' && (
          <p className="note">Buyers cannot take this much right now, so your sale is grouped with everyone else selling and all get one price. We finish it for you. Anything that does not sell comes back.</p>
        )}
        {complete && way === 'wait' && (
          <p className="note">Buyers cannot take this much right now. What they can take sells at once, and the rest waits for more buyers. There is no set time.</p>
        )}

        {!wallet ? (
          <button type="button" className="primary large full" disabled={busy} onClick={start}>{busy ? 'One moment…' : `Start free to ${buying ? 'buy' : 'sell'}`}</button>
        ) : review && complete ? (
          <div className="confirm" role="group" aria-label="Confirm">
            <button type="button" className="primary large" disabled={busy} onClick={confirm}>
              {busy ? 'One moment…' : ownPrice ? 'Yes, save my price' : `Yes, ${buying ? 'buy' : 'sell'}`}
            </button>
            <button type="button" className="large" disabled={busy} onClick={() => setReview(false)}>Go back</button>
          </div>
        ) : (
          <button className="primary large full" disabled={busy || !complete}>{!amount.value ? 'Enter amount' : `${buying ? 'Buy' : 'Sell'} ${title}`}</button>
        )}
        {review && complete && way === 'now' && <p className="note">If the price gets worse before it goes through, nothing happens and you keep your {buying ? 'money' : 'units'}.</p>}
      </form>

      {wallet && account?.offers.some((o) => o.asset.code === asset.code) && (
        <Offers code={asset.code} account={account} wallet={wallet} busy={busy} run={run} />
      )}

      <details className="fold">
        <summary>More options</summary>
        <label className="toggle">
          <input type="checkbox" checked={ownPrice} onChange={(e) => { change(setOwnPrice)(e.target.checked); setAmount('') }} />
          Set my own price and wait for someone to agree
        </label>
        <h3>Offers from other people</h3>
        <OrderBook quote={quote} />
      </details>
    </>
  )
}
