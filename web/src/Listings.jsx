import { useEffect, useState } from 'react'
import { Operation } from '@stellar/stellar-sdk'
import { UNIT, USDC, assetOf, decimal, format, horizon, offerOperation, submit, toUnits } from '../../shared/testnet.js'
import { titleOf } from './assets.js'
import { useLocal } from './currency.js'
import { Dropdown } from './Dropdown.jsx'
import { money } from './Markets.jsx'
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

/** Everything anyone has put up for sale, cheapest first within each fund. */
async function readListings() {
  const found = await Promise.all(ALL.map(async ({ code }) => {
    const { records } = await horizon.offers().selling(assetOf(market, code)).buying(USDC).limit(100).call()
    return records.map((r) => ({ id: r.id, code, seller: r.seller, units: toUnits(r.amount), price: toUnits(Number(r.price).toFixed(7)) }))
  }))
  return found.flat().filter((l) => l.price > 0n && l.units > 0n)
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
  const choices = ALL.map((a) => ({ value: a.code, label: titleOf(a.code) }))

  return (
    <div className="view">
      <header>
        <h1>Market</h1>
        <p className="lead">Put your fund units up at your own price, or buy what someone else is selling. Ownership moves the moment it is paid.</p>
        <p className="more-links"><a href="#/markets">All stock funds</a><a href="#/bills">Treasury bills</a></p>
      </header>
      <StartBox {...shared} />
      {wallet && (
        <section className="panel form-card" aria-labelledby="list-title">
          <h2 id="list-title">Sell yours</h2>
          <form onSubmit={list}>
            <div className="field">What
              <Dropdown label="What to sell" value={code} onChange={(next) => { setPicked(next); setPrice('') }}
                options={ALL.map((a) => ({ value: a.code, label: `${titleOf(a.code)} · ${format(free(a.code))} free` }))} />
            </div>
            <label>How many units?
              <input inputMode="decimal" value={unitsText} onChange={(e) => setUnits(e.target.value)} placeholder="10" />
            </label>
            <label>Your price for one unit, in dollars
              <input inputMode="decimal" value={priceText} onChange={(e) => setPrice(e.target.value)} placeholder={value ? format(value) : ''} />
            </label>
            <p className="note">
              Value now {money(value)}{lowest ? `, cheapest listing ${money(lowest)}` : ''}. The cheapest listing sells first.
              If a buyer is already offering your price or more, it sells at once.
            </p>
            {problem && <p className="problem" role="alert">{problem}</p>}
            <button type="submit" className="primary large full" disabled={busy || !units || !price || Boolean(problem)}>
              {units && price && !problem ? `List for ${money((units * price) / UNIT)}` : 'List for sale'}
            </button>
          </form>
        </section>
      )}
      {wallet && <div className="panel"><Offers {...shared} /></div>}
      <section className="panel listings" aria-labelledby="sale-title">
        <div className="title-row">
          <h2 id="sale-title">For sale now</h2>
          <Dropdown label="Show" value={only} onChange={setOnly} options={[{ value: 'all', label: 'Everything' }, ...choices]} />
        </div>
        {listings === null && <p className="note">Loading…</p>}
        {listings !== null && shown.length === 0 && <p className="note">Nothing is listed here yet.</p>}
        <ul>
          {shown.map((item) => {
            const worth = valueOf(state, item.code)
            const gap = worth ? Number(((item.price - worth) * 10_000n) / worth) / 100 : null
            const mine = item.seller === wallet?.address
            return (
              <li key={item.id}>
                <span className="cell"><Coin code={item.code} /><span><strong>{titleOf(item.code)}</strong>
                  <small>{mine ? 'Your listing' : item.seller === market.maker ? 'Test market maker' : `Seller ${short(item.seller)}`}</small></span></span>
                <span><small>Units</small>{format(item.units)}</span>
                <span><small>Each</small>{money(item.price)}{local(item.price) && <small>{local(item.price)}</small>}</span>
                <span><small>Against value</small>{gap === null ? '—' : Math.abs(gap) < 0.01 ? 'At value' : `${Math.abs(gap).toFixed(2)}% ${gap > 0 ? 'above' : 'below'}`}</span>
                {mine || !wallet ? <span /> : (
                  <button type="button" className="primary" disabled={busy || !account || account.usdc < item.price / 100n} onClick={() => buy(item)}
                    aria-label={`Buy ${format(item.units)} units of ${titleOf(item.code)} at ${money(item.price)}`}>
                    {account && (item.units * item.price) / UNIT > account.usdc ? 'Buy what I can' : `Buy for ${money((item.units * item.price) / UNIT)}`}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
        <p className="note">These are test funds. Buying takes the cheapest units first, so you never pay more than the price shown and may pay less.</p>
      </section>
    </div>
  )
}
