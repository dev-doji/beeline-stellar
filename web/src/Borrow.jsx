import { useState } from 'react'
import { format, toUnits } from '../../shared/testnet.js'
import { titleOf } from './assets.js'
import { useLocal } from './currency.js'
import { Dropdown } from './Dropdown.jsx'
import { listed } from './Listings.jsx'
import { MAX_BPS, borrow, percent, plan, repay } from './lending.js'
import { money } from './Markets.jsx'
import { StartBox } from './StartBox.jsx'
import { market } from './useMarket.js'

const CHOICES = [['Careful', 2500n], ['Balanced', 3500n], ['Most', 4900n]]

const amountOf = (text) => {
  try {
    return text.trim() ? toUnits(text) : 0n
  } catch {
    return null
  }
}

/** Get cash against a fund you own, without selling it. */
export function Borrow(shared) {
  const { state, account, wallet, busy, run } = shared
  const local = useLocal()
  const [picked, setCode] = useState('')
  const [text, setText] = useState('')
  const [share, setShare] = useState(3500n)
  // Until the user picks, start on the fund they hold the most of.
  const worthHeld = (a) => (account?.assets[a.code].units ?? 0n) * (state?.quotes[a.code]?.value ?? 0n)
  const code = picked || market.assets.reduce((best, a) => (worthHeld(a) > worthHeld(best) ? a : best)).code
  const asset = market.assets.find((a) => a.code === code)
  const price = state?.quotes[code]?.value
  const loan = account?.loans?.[code]
  // Units put up for sale on the Market page cannot also be locked.
  const free = (of) => (account?.assets[of]?.units ?? 0n) - listed(account, of)
  const held = free(code)
  const amount = amountOf(text)
  const pool = state?.pool
  const terms = amount > 0n && price ? plan({ amount, share, price, loan }) : null
  // The most this choice allows with everything held.
  const most = price ? ((held + (loan?.collateral ?? 0n)) * price / 10_000_000n) * share / 10_000n - (loan?.debt ?? 0n) : 0n
  const limit = most > 0n ? (most * 10_000n) / 10_050n : 0n
  const problem = amount === null ? 'Enter a number, like 100.'
    : !terms ? ''
      : amount < 10_000_000n ? 'The smallest loan is $1.'
        : terms.lock > held ? (limit >= 10_000_000n ? `With your ${titleOf(code)} this choice allows up to ${money(limit)}.` : `You need some ${titleOf(code)} first. Buy it on the Trade page.`)
          : pool && amount > pool.cash ? `The pool has ${money(pool.cash)} to lend right now.`
            : ''
  const loans = market.assets.filter((a) => account?.loans?.[a.code]?.debt > 0n)

  const submit = (event) => {
    event.preventDefault()
    run('Borrowing…', () => borrow(wallet, asset, terms.lock, amount), `Done. ${money(amount)} is in your cash.`)
      .then((ok) => ok && setText(''))
  }

  return (
    <div className="view">
      <header>
        <h1>Borrow</h1>
        <p className="lead">Need money? Don't sell. Lock some of a fund, get dollars now, and have it back when you repay.</p>
      </header>
      <StartBox {...shared} />
      {loans.map((a) => {
        const mine = account.loans[a.code]
        const all = mine.debt + mine.debt / 1000n + 1n // interest keeps adding; the contract takes only what is owed
        return (
          <section className="panel loan" key={a.code} aria-label={`Your loan against ${titleOf(a.code)}`}>
            <h2>Your loan against {titleOf(a.code)}</h2>
            <dl className="facts">
              <div><dt>You owe</dt><dd>{money(mine.debt)}{local(mine.debt) && <small>{local(mine.debt)}</small>}</dd></div>
              <div><dt>Locked</dt><dd>{format(mine.collateral)} units</dd></div>
              <div><dt>Price now</dt><dd>{money(mine.price)}</dd></div>
              <div><dt>Sold if price falls below</dt><dd>{money(mine.close_price)}</dd></div>
            </dl>
            <button type="button" className="primary" disabled={busy || account.usdc < mine.debt}
              onClick={() => run('Repaying…', () => repay(wallet, a, all < account.usdc ? all : account.usdc), 'Loan repaid. Your units are back.')}>
              Repay all and unlock
            </button>
            {account.usdc < mine.debt && <p className="problem">You need {money(mine.debt - account.usdc)} more cash to repay it all.</p>}
          </section>
        )
      })}
      {wallet && (
        <section className="panel form-card" aria-labelledby="borrow-title">
          <h2 id="borrow-title">New loan</h2>
          <form onSubmit={submit}>
            <div className="field">Against
              <Dropdown label="Borrow against" value={code} onChange={setCode}
                options={market.assets.map((a) => ({ value: a.code, label: `${titleOf(a.code)} · you have ${format(free(a.code))}` }))} />
            </div>
            <label>How much do you need, in dollars?
              <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder="100" />
            </label>
            <div className="field">How careful?
              <div className="choices" role="radiogroup" aria-label="How careful">
                {CHOICES.map(([name, bps]) => (
                  <button type="button" key={name} role="radio" aria-checked={share === bps} onClick={() => setShare(bps)}>
                    {name}<small>{Number(bps) / 100}% of value</small>
                  </button>
                ))}
              </div>
            </div>
            {terms && !problem && (
              <dl className="facts">
                <div><dt>One-off fee (0.5%)</dt><dd>{money(terms.fee)}</dd></div>
                <div><dt>Interest a year, now</dt><dd>{pool ? percent(pool.borrow_rate) : '—'}</dd></div>
                <div><dt>Units to lock</dt><dd>{format(terms.lock)}</dd></div>
                <div><dt>Sold if price falls below</dt><dd>{money(terms.sellBelow)}<small>{Math.max(0, Math.round(100 - Number(terms.sellBelow * 1000n / price) / 10))}% below today</small></dd></div>
              </dl>
            )}
            {problem && <p className="problem" role="alert">{problem}</p>}
            <button type="submit" className="primary large full" disabled={busy || !terms || Boolean(problem)}>Borrow</button>
          </form>
          <p className="note">
            The interest rate moves with how much of the pool is lent out. If the price falls below the line above,
            anyone may repay your loan and take units worth 8% more than the debt. You keep the rest.
            The most you can ever borrow is {Number(MAX_BPS) / 100}% of the value.
          </p>
        </section>
      )}
    </div>
  )
}
