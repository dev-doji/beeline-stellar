import { useState } from 'react'
import { toUnits } from '../../shared/testnet.js'
import { useLocal } from './currency.js'
import { RESERVE_PERCENT, earnRate, percent, supply, withdraw } from './lending.js'
import { money } from './Markets.jsx'
import { StartBox } from './StartBox.jsx'

const amountOf = (text) => {
  try {
    return text.trim() ? toUnits(text) : 0n
  } catch {
    return null
  }
}

/** Lend your cash to borrowers and earn their interest. */
export function Earn(shared) {
  const { state, account, wallet, busy, run } = shared
  const local = useLocal()
  const [text, setText] = useState('')
  const [out, setOut] = useState(false)
  const pool = state?.pool
  const [shares, worth] = account?.lent ?? [0n, 0n]
  const amount = amountOf(text)
  const most = out ? (worth < (pool?.cash ?? 0n) ? worth : pool?.cash ?? 0n) : account?.usdc ?? 0n
  const problem = amount === null ? 'Enter a number, like 100.'
    : amount > 0n && amount < 10_000_000n ? 'The smallest amount is $1.'
      : amount > most ? (out ? `You can take out ${money(most)} right now.` : `You have ${money(most)} in cash.`)
        : ''
  const used = pool && pool.lenders > 0n ? Number(pool.borrowed * 1000n / pool.lenders) / 10 : 0

  const submit = (event) => {
    event.preventDefault()
    const action = out
      ? () => withdraw(wallet, amount >= worth ? shares : (shares * amount) / worth)
      : () => supply(wallet, amount)
    run(out ? 'Taking your money out…' : 'Lending…', action, out ? 'Done. It is back in your cash.' : 'Done. Your money is now earning.')
      .then((ok) => ok && setText(''))
  }

  return (
    <div className="view">
      <header>
        <h1>Earn</h1>
        <p className="lead">Lend your dollars to people who borrow against their funds, and earn the interest they pay.</p>
      </header>
      <StartBox {...shared} />
      <section className="panel" aria-label="The pool">
        <dl className="facts">
          <div><dt>You earn a year, now</dt><dd className="big">{pool ? earnRate(pool) : '—'}</dd></div>
          <div><dt>Borrowers pay</dt><dd className="big">{pool ? percent(pool.borrow_rate) : '—'}</dd></div>
          <div><dt>Pool size</dt><dd className="big">{money(pool?.lenders)}</dd></div>
          <div><dt>Lent out now</dt><dd className="big">{pool ? `${Math.round(used)}%` : '—'}</dd></div>
          {wallet && <div><dt>Your money here</dt><dd className="big">{money(worth)}{worth >= 100_000n && local(worth) && <small>{local(worth)}</small>}</dd></div>}
        </dl>
      </section>
      {wallet && (
        <section className="panel form-card" aria-label="Lend or take out">
          <form onSubmit={submit}>
            <div className="choices two" role="radiogroup" aria-label="What to do">
              <button type="button" role="radio" aria-checked={!out} onClick={() => { setOut(false); setText('') }}>Lend</button>
              <button type="button" role="radio" aria-checked={out} onClick={() => { setOut(true); setText('') }}>Take out</button>
            </div>
            <label>Amount in dollars
              <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder="100" />
            </label>
            {problem && <p className="problem" role="alert">{problem}</p>}
            <button type="submit" className="primary large full" disabled={busy || !amount || Boolean(problem)}>
              {out ? 'Take out' : 'Start earning'}
            </button>
          </form>
          <p className="note">
            Where it comes from: borrowers' interest. {100 - RESERVE_PERCENT}% goes to lenders and {RESERVE_PERCENT}% to Beeline's reserves,
            which take losses before you do. The rate is not fixed, you can lose money if prices crash faster than
            loans can be closed, and you can only take out what is not lent out.
          </p>
        </section>
      )}
    </div>
  )
}
