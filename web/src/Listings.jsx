import { useEffect, useState } from 'react'
import { Operation } from '@stellar/stellar-sdk'
import { UNIT, USDC, assetOf, decimal, format, horizon, offerOperation, submit, toUnits } from '../../shared/testnet.js'
import { titleOf } from './assets.js'
import { useLocal } from './currency.js'
import { Dropdown } from './Dropdown.jsx'
import { money } from './Markets.jsx'
import { Fit, trim } from './parts.jsx'
import { StartBox } from './StartBox.jsx'
import { Offers } from './Trade.jsx'
import { Coin } from './ui.jsx'
import { market } from './useMarket.js'
import { approve } from './wallet.js'

const short = (address) => `${address.slice(0, 4)}…${address.slice(-4)}`
const up = (a, b) => (a + b - 1n) / b
const amountOf = (text) => {
  try {
    return text.trim() ? toUnits(text) : 0n
  } catch {
    return null
  }
}

/** Everything that can be listed: the stock funds and the test bills. */
const ALL = [...market.assets, ...(market.bills ?? [])]
const valueOf = (state, code) => state?.quotes[code]?.value ?? state?.bills?.[code]
const heldOf = (account, code) => account?.assets[code]?.units ?? account?.bills?.[code]?.units ?? 0n
const approvedOf = (account, code) => (account.assets[code] ?? account.bills?.[code])?.approved

/** Units of `code` already promised to the user's own listings, which cannot be promised twice. */
export const listed = (account, code) =>
  (account?.offers ?? []).filter((o) => o.side === 'sell' && o.asset.code === code).reduce((sum, o) => sum + o.amount, 0n)

/** What people have put up for sale, cheapest first within each fund. The test market maker's offers are left out. */
async function readListings() {
  const found = await Promise.all(ALL.map(async ({ code }) => {
    const { records } = await horizon.offers().selling(assetOf(market, code)).buying(USDC).limit(100).call()
    return records.map((r) => ({ id: r.id, code, seller: r.seller, units: toUnits(r.amount), price: toUnits(Number(r.price).toFixed(7)) }))
  }))
  return found.flat().filter((l) => l.seller !== market.maker && l.price > 0n && l.units > 0n)
    .sort((a, b) => a.code.localeCompare(b.code) || Number(a.price - b.price))
}

/** A marketplace: put units up at your own price, or buy what others have put up. */
export function Listings(shared) {
  const { state, account, wallet, busy, run } = shared
  const local = useLocal()
  const [listings, setListings] = useState(null)
  const [only, setOnly] = useState('all')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let stopped = false
    const load = () => readListings().then((found) => !stopped && setListings(found), () => {})
    load()
    const timer = setInterval(() => !document.hidden && load(), 15000)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [version])
  const reload = () => setVersion((v) => v + 1)

  const [picked, setPicked] = useState('')
  const [unitsText, setUnits] = useState('')
  const [priceText, setPrice] = useState('')
  const free = (code) => heldOf(account, code) - listed(account, code)
  const code = picked || ALL.reduce((best, a) => (free(a.code) > free(best.code) ? a : best)).code
  const units = amountOf(unitsText)
  const value = valueOf(state, code)
  const price = priceText.trim() ? amountOf(priceText) : value
  const lowest = listings?.find((l) => l.code === code && l.seller !== wallet?.address)?.price
  const problem = units === null || price === null ? 'Enter numbers, like 10 and 19.50.'
    : units > free(code) ? `You have ${format(free(code))} units free to list.`
      : ''

  const list = (event) => {
    event.preventDefault()
    run('Listing…', () => submit(wallet, [offerOperation(assetOf(market, code), false, units, price)]),
      `Listed ${format(units)} units of ${titleOf(code)} at ${money(price)} each.`)
      .then((ok) => {
        if (ok) setUnits('')
        reload()
      })
  }

  /** Take `item.units` (or what the cash covers), never paying more per unit than its price. */
  const buy = (item) => {
    const asset = ALL.find((a) => a.code === item.code)
    const most = (account.usdc * UNIT) / item.price
    const take = item.units < most ? item.units : most
    run('Buying…', async (report) => {
      if (!approvedOf(account, item.code)) await approve(wallet, asset, report)
      report('Buying…')
      return submit(wallet, [Operation.pathPaymentStrictReceive({
        sendAsset: USDC, sendMax: decimal(up(take * item.price, UNIT)), destination: wallet.address,
        destAsset: assetOf(market, item.code), destAmount: decimal(take)
      })])
    }, `Done. ${format(take)} units of ${titleOf(item.code)} are yours.`).then(reload)
  }

  const shown = (listings ?? []).filter((l) => only === 'all' || l.code === only)
  const owned = wallet && account && ALL.some((a) => free(a.code) > 0n)

  return (
    <div className="view">
      <header>
        <h1>Market</h1>
        <p className="lead">Buy fund units from other people, or sell yours at your own price.</p>
        <p className="more-links"><a href="#/">All stock funds</a><a href="#/bills">Treasury bills</a></p>
      </header>

      <div className="deal main-first">
        <div className="deal-main">
          <section className="panel" aria-labelledby="sale-title">
            <h2 id="sale-title">For sale now</h2>
            <div className="chips" role="group" aria-label="Show">
              {[{ value: 'all', label: 'Everything' }, ...ALL.map((a) => ({ value: a.code, label: titleOf(a.code) }))].map(({ value, label }) => (
                <button key={value} type="button" aria-pressed={only === value} onClick={() => setOnly(value)}>{label}</button>
              ))}
            </div>
            {listings === null && <p className="note">Loading…</p>}
            {listings !== null && shown.length === 0 && <p className="note">Nobody has listed anything here yet.</p>}
            <ul className="items">
              {shown.map((item) => {
                const worth = valueOf(state, item.code)
                const gap = worth ? Number(((item.price - worth) * 10_000n) / worth) / 100 : null
                const mine = item.seller === wallet?.address
                const total = (item.units * item.price) / UNIT
                return (
                  <li key={item.id} className="row">
                    <span className="cell"><Coin code={item.code} /><span><strong>{titleOf(item.code)}</strong>
                      <small>{format(item.units)} units · {mine ? 'yours' : `seller ${short(item.seller)}`}</small></span></span>
                    <span className="end"><strong>{money(item.price)} each</strong>
                      <small>{gap === null ? ' ' : Math.abs(gap) < 0.01 ? 'at market value' : `${Math.abs(gap).toFixed(2)}% ${gap > 0 ? 'above' : 'below'} value`}</small></span>
                    {mine || !wallet ? <span className="tag test">{mine ? 'Your listing' : 'Start free to buy'}</span> : (
                      <button type="button" className="primary" disabled={busy || !account || account.usdc < item.price / 100n} onClick={() => buy(item)}
                        aria-label={`Buy ${format(item.units)} units of ${titleOf(item.code)} at ${money(item.price)}`}>
                        {account && total > account.usdc ? 'Buy what I can' : `Buy all · ${money(total)}`}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
            <p className="note">Test funds. Only listings from people are shown; our test market maker also sells on each <a href="#/">fund's page</a>. You never pay more than the price shown, and may pay less: the cheapest units are taken first.</p>
          </section>
          {wallet && account?.offers.length > 0 && <div className="panel"><Offers {...shared} /></div>}
        </div>

        <div className="deal-side">
          <StartBox {...shared} />
          {wallet && (
            <form className="panel deal-ticket" onSubmit={list} aria-labelledby="list-title">
              <h2 id="list-title">Sell yours</h2>
              {!owned ? (
                <p className="note">You have nothing to sell yet. <a href="#/">Buy a fund first</a>.</p>
              ) : (
                <>
                  <div className="field">
                    <span className="ask">What you are selling</span>
                    <Dropdown label="What to sell" value={code} onChange={(next) => { setPicked(next); setPrice(''); setUnits('') }}
                      options={ALL.map((a) => ({ value: a.code, label: `${titleOf(a.code)} · ${format(free(a.code))} free` }))} />
                  </div>
                  <div className="well">
                    <label className="ask" htmlFor="list-units">Units</label>
                    <div className="amount">
                      <Fit text={unitsText}><input id="list-units" inputMode="decimal" autoComplete="off" placeholder="0" value={unitsText} onChange={(e) => setUnits(e.target.value)} /></Fit>
                    </div>
                    <div className="chips">
                      {[['A quarter', 4n], ['Half', 2n], ['All', 1n]].map(([name, part]) => (
                        <button key={name} type="button" disabled={free(code) <= 0n} onClick={() => setUnits(trim(decimal(free(code) / part)))}>{name}</button>
                      ))}
                    </div>
                  </div>
                  <div className="well">
                    <label className="ask" htmlFor="list-price">Your price for each</label>
                    <div className="amount">
                      <span className="sign">$</span>
                      <Fit text={priceText}><input id="list-price" inputMode="decimal" autoComplete="off" placeholder={value ? format(value) : '0'} value={priceText} onChange={(e) => setPrice(e.target.value)} /></Fit>
                    </div>
                    <p className="note">Left empty, it uses the market value, {money(value)}.</p>
                  </div>
                  <dl className="rows">
                    <div><dt>Cheapest person's listing</dt><dd>{lowest ? money(lowest) : 'None'}</dd></div>
                    <div><dt>You receive when sold</dt><dd>{units && price && !problem ? money((units * price) / UNIT) : '—'}</dd></div>
                  </dl>
                  {problem && <p className="problem" role="alert">{problem}</p>}
                  <button type="submit" className="primary large full" disabled={busy || !units || !price || Boolean(problem)}>
                    {!units ? 'Enter how many units' : 'List for sale'}
                  </button>
                  <p className="note">The cheapest offer sells first. If someone already offers your price, it sells at once.</p>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
