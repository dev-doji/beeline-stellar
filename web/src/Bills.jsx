import { useEffect, useState } from 'react'
import { BILLS, billLink, readBill, sellNow } from './bills.js'
import { useLocal } from './currency.js'
import { money } from './Markets.jsx'
import { UNIT, format, toUnits } from '../../shared/testnet.js'
import { listed } from './Listings.jsx'
import { RealBills } from './RealBills.jsx'
import { StartBox } from './StartBox.jsx'
import { buyBill, cost, redeemBill } from './treasury.js'
import { approve } from './wallet.js'
import { market } from './useMarket.js'

const dollars = (n, places = 2) => `$${n.toLocaleString('en', { minimumFractionDigits: places, maximumFractionDigits: places })}`

/** Real government bill tokens, and how much of them could be sold at this moment. */
function NigeriaBill({ bill, state, account, wallet, busy, run }) {
  const local = useLocal()
  const [text, setText] = useState('')
  const info = state?.series?.[bill.code]
  const face = info?.terms.face
  const held = account?.bills?.[bill.code]?.units ?? 0n
  const free = held - listed(account, bill.code)
  const ended = info && Date.now() / 1000 + state.clockGap >= Number(info.terms.matures)
  let units = 0n
  try {
    units = text.trim() ? toUnits(text) : 0n
  } catch {
    units = null
  }
  const price = info && units > 0n ? cost(info, units) : null
  const problem = units === null ? 'Enter a number, like 10.'
    : price && units > info.available ? `Only ${format(info.available)} can be sold right now.`
      : price && account && price.most > account.usdc ? `You have ${money(account.usdc)} in cash.`
        : ''

  const buy = (event) => {
    event.preventDefault()
    run('Buying…', async (report) => {
      if (!account.bills?.[bill.code]?.approved) await approve(wallet, bill, report)
      report('Buying…')
      return buyBill(wallet, bill, units, price.most)
    }, `Done. ${format(units)} Nigeria bills are yours.`).then((ok) => ok && setText(''))
  }
  const collect = () => run('Paying you…', () => redeemBill(wallet, bill, free), `Paid. ${money((free * face) / UNIT)} is in your cash.`)

  return (
    <section className="panel bill form-card" aria-label="Nigerian Treasury bill, test">
      <h2>Nigerian Treasury bill <span className="tag test">Test</span></h2>
      <p className="note">
        Buy below face value and be paid face value
        on {new Date(bill.matures).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' })}.
        Each was ₦{bill.naira.toLocaleString('en')} when it opened. Need money sooner? Sell yours on the Market page.
      </p>
      <dl className="facts">
        <div><dt>Price now</dt><dd className="big">{money(info?.price)}{info && local(info.price) && <small>{local(info.price)}</small>}</dd></div>
        <div><dt>Pays on the date</dt><dd className="big">{money(face)}</dd></div>
        <div><dt>Gain if you wait</dt><dd className="big">{info ? `${(Number(face - info.price) * 100 / Number(info.price)).toFixed(1)}%` : '—'}</dd></div>
        {held > 0n && <div><dt>You hold</dt><dd className="big">{format(held)}</dd></div>}
      </dl>
      {ended && held > free && <p className="note">{format(held - free)} are listed on the Market. Cancel the listing to collect them.</p>}
      {ended
        ? wallet && free > 0n && <button type="button" className="primary large full" disabled={busy} onClick={collect}>Collect {money((free * face) / UNIT)}</button>
        : wallet && (
          <form onSubmit={buy}>
            <label>How many bills?
              <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder="10" />
            </label>
            {price && !problem && <p className="note">You pay about {money(price.total)}, fee included, and receive {money((units * face) / UNIT)} on the date.</p>}
            {problem && <p className="problem" role="alert">{problem}</p>}
            <button type="submit" className="primary large full" disabled={busy || !account || !price || Boolean(problem)}>Buy</button>
          </form>
        )}
      <p className="note">
        A stand-in for the real thing: the government has not issued it. A contract holds the full face value of
        every bill sold, in test dollars, so it can pay. It is kept in dollars, so it does not follow the naira.
        Auction rate used: {(bill.rate * 100).toFixed(2)}%, 23 December 2026.
      </p>
    </section>
  )
}

export function Bills(shared) {
  const [found, setFound] = useState({})
  const [failed, setFailed] = useState(false)
  const [text, setText] = useState('1000')
  const wanted = Number(text.replaceAll(',', ''))

  useEffect(() => {
    let stopped = false
    const load = () => Promise.all(BILLS.map(({ code }) => readBill(code)))
      .then((all) => {
        if (stopped) return
        setFound(Object.fromEntries(BILLS.map(({ code }, i) => [code, all[i]])))
        setFailed(false)
      })
      .catch(() => !stopped && setFailed(true))
    load()
    const timer = setInterval(() => !document.hidden && load(), 60_000)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [])

  return (
    <div className="view">
      <header>
        <h1>Treasury bills</h1>
        <p className="lead">Lend to a government and be paid more back.</p>
      </header>
      {!market.bills?.length && (
        <section className="panel bill" aria-labelledby="ng-title">
          <h2 id="ng-title">Nigerian Treasury bills <span className="tag test">Coming soon</span></h2>
          <p className="note">There is no real Nigerian Treasury bill on Stellar that we could find, so there is nothing to buy here yet.</p>
        </section>
      )}
      {market.bills?.length > 0 && <StartBox {...shared} />}
      {(market.bills ?? []).map((bill) => <NigeriaBill key={bill.code} bill={bill} {...shared} />)}
      <h2 className="section-title">US and Mexican bills <span className="tag live">Live</span></h2>
      <p className="note">Real tokens on Stellar's main network, with real prices and real offers.</p>
      {failed && <p className="problem" role="alert">Can't reach Stellar's main network right now. Trying again in a minute.</p>}
      <RealBills />
      <section className="panel form-card">
        <label>If you wanted to sell this much today, in dollars
          <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      </section>
      <div className="pair">
        {BILLS.map(({ code, title, about }) => {
          const bill = found[code]
          const sale = bill?.price && wanted > 0 ? sellNow(bill, wanted) : null
          return (
            <section className="panel bill" key={code} aria-label={title}>
              <h2>{title} <small>{code}</small></h2>
              <p className="note">{about}</p>
              <dl className="facts">
                <div><dt>Price</dt><dd className="big">{bill?.price ? dollars(bill.price, 4) : '—'}</dd></div>
                <div><dt>Six months, in dollars</dt><dd className={`big ${bill?.change >= 0 ? 'up' : 'down'}`}>{bill?.change == null ? '—' : `${bill.change >= 0 ? '+' : '−'}${Math.abs(bill.change).toFixed(1)}%`}</dd></div>
                <div><dt>Buyers waiting with</dt><dd>{bill ? dollars(bill.buyers, 0) : '—'}</dd></div>
                <div><dt>Accounts holding it</dt><dd>{bill?.holders?.toLocaleString('en') ?? '—'}</dd></div>
              </dl>
              {sale && (
                <p className="answer" role="status">
                  {sale.unsold > 0.01
                    ? <>Only {dollars(wanted - sale.unsold)} could be sold now; {dollars(sale.unsold)} would have to wait.</>
                    : <>You would get <strong>{dollars(sale.got)}</strong>, {sale.cost < 0.01 ? 'at almost no cost' : `${sale.cost.toFixed(2)}% under the price`}.</>}
                </p>
              )}
              <p><a href={billLink(code)} target="_blank" rel="noreferrer">See the public record</a></p>
            </section>
          )
        })}
      </div>
      <p className="note">
        Borrowing against these is not built yet. Etherfuse issues them, can take them back,
        and sets who may buy. Beeline has no tie to Etherfuse.
      </p>
    </div>
  )
}
