import { useState } from 'react'
import { decimal, toUnits } from '../../shared/testnet.js'
import { useLocal } from './currency.js'
import { RESERVE_PERCENT, earnRate, percent, supply, withdraw } from './lending.js'
import { money } from './Markets.jsx'
import { Fit, trim } from './parts.jsx'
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

  const yearly = pool && amount > 0n && !problem ? (amount * BigInt(pool.supply_rate)) / 10_000n : null
  const switchTo = (to) => {
    setOut(to)
    setText('')
  }

  return (
    <div className="view">
      <header>
        <h1>Earn</h1>
        <p className="lead">Lend your dollars to people who borrow against their funds, and earn the interest they pay.</p>
      </header>

      <div className="deal">
        <div className="deal-main">
          <section className="panel" aria-label="The pool">
            <p className="ask">You earn a year, right now</p>
            <p className="rate">{pool ? earnRate(pool) : '—'}</p>
            <dl className="rows">
              {wallet && <div><dt>Your money here</dt><dd>{money(worth)}{worth >= 100_000n && local(worth) && <small> · {local(worth)}</small>}</dd></div>}
              <div><dt>Borrowers pay</dt><dd>{pool ? percent(pool.borrow_rate) : '—'}</dd></div>
              <div><dt>Money in the pool</dt><dd>{money(pool?.lenders)}</dd></div>
              <div><dt>Lent out now</dt><dd>{pool ? `${Math.round(used)}%` : '—'}</dd></div>
            </dl>
          </section>
          <section className="panel" aria-labelledby="how-title">
            <h2 id="how-title">How it works</h2>
            <ol className="steps">
              <li><strong>Lend</strong><span>Your dollars join the pool.</span></li>
              <li><strong>Earn</strong><span>Borrowers pay interest. {100 - RESERVE_PERCENT}% goes to lenders, {RESERVE_PERCENT}% to reserves that take losses first.</span></li>
              <li><strong>Take out</strong><span>Any time, up to what is not lent out.</span></li>
            </ol>
            <p className="note">The rate changes, and you can lose money if prices crash faster than loans can be closed.</p>
          </section>
        </div>

        <div className="deal-side">
          <StartBox {...shared} />
          {wallet && (
            <form className="panel deal-ticket" onSubmit={submit} aria-label="Lend or take out">
              <div className="switch wide" role="group" aria-label="What to do">
                <button type="button" aria-pressed={!out} onClick={() => switchTo(false)}>Lend</button>
                <button type="button" aria-pressed={out} onClick={() => switchTo(true)}>Take out</button>
              </div>
              <div className="well">
                <label className="ask" htmlFor="earn-amount">{out ? 'You take out' : 'You lend'}</label>
                <div className="amount">
                  <span className="sign">$</span>
                  <Fit text={text}><input id="earn-amount" inputMode="decimal" autoComplete="off" placeholder="0" value={text} onChange={(e) => setText(e.target.value)} /></Fit>
                </div>
                <div className="chips">
                  {[['A quarter', 4n], ['Half', 2n], ['All', 1n]].map(([name, part]) => (
                    <button key={name} type="button" disabled={most <= 0n} onClick={() => setText(trim(decimal(most / part)))}>{name}</button>
                  ))}
                </div>
              </div>
              <dl className="rows">
                <div><dt>{out ? 'You can take out' : 'Cash you have'}</dt><dd>{money(most)}</dd></div>
                {!out && <div><dt>A year from now, about</dt><dd>{yearly === null ? '—' : `+${money(yearly)}`}</dd></div>}
              </dl>
              {problem && <p className="problem" role="alert">{problem}</p>}
              <button type="submit" className="primary large full" disabled={busy || !amount || Boolean(problem)}>
                {!amount ? 'Enter an amount' : out ? 'Take out' : 'Start earning'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
