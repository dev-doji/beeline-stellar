import { useState } from 'react'
import { UNIT, format, toUnits } from '../../shared/testnet.js'
import { useLocal } from './currency.js'
import { listed } from './Listings.jsx'
import { money } from './Markets.jsx'
import { buyBill, cost, redeemBill } from './treasury.js'
import { approve } from './wallet.js'

/** A test Nigerian bill, shown only when a deployment has one. */
export function NigeriaBill({ bill, state, account, wallet, busy, run }) {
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
