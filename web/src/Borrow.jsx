import { useState } from 'react'
import { decimal, format, toUnits } from '../../shared/testnet.js'
import { titleOf } from './assets.js'
import { useLocal } from './currency.js'
import { listed } from './Listings.jsx'
import { GRACE_DAYS, MAX_BPS, TERMS, borrow, dueDate, percent, plan, repay } from './lending.js'
import { money } from './Markets.jsx'
import { Field, Pill, trim } from './parts.jsx'
import { StartBox } from './StartBox.jsx'
import { Coin } from './ui.jsx'
import { market } from './useMarket.js'

const CHOICES = [['Careful', 2500n], ['Balanced', 3500n], ['Most', 4900n]]

const amountOf = (text) => {
  try {
    return text.trim() ? toUnits(text) : 0n
  } catch {
    return null
  }
}

/** The most this choice allows against everything held of one fund, in dollar units. */
function limitOf({ state, account }, code, share, term) {
  const each = state?.quotes[code]?.value
  const loan = account?.loans?.[code]
  // Units put up for sale on the Market page cannot also be locked.
  const free = (account?.assets[code]?.units ?? 0n) - listed(account, code)
  const most = each ? ((free + (loan?.collateral ?? 0n)) * each / 10_000_000n) * share / 10_000n - (loan?.debt ?? 0n) : 0n
  // The fee and the term's interest are owed too, so they come out of what can be borrowed.
  const year = 10_000n * 365n
  const charge = term.extra * BigInt(term.days)
  const room = most - ((loan?.debt ?? 0n) * charge) / year - 100n
  return room > 0n ? (room * year) / (year + 50n * 365n + charge) : 0n
}

/** Borrow dollars against one fund. Used on the Borrow page and on each fund's own page. */
export function BorrowBox({ code, share, setShare, state, account, wallet, busy, run }) {
  const [text, setText] = useState('')
  const [term, setTerm] = useState(TERMS[1])
  const asset = market.assets.find((a) => a.code === code)
  const price = state?.quotes[code]?.value
  const loan = account?.loans?.[code]
  const held = (account?.assets[code]?.units ?? 0n) - listed(account, code)
  const amount = amountOf(text)
  const pool = state?.pool
  const terms = amount > 0n && price ? plan({ amount, share, price, loan, term }) : null
  const limit = limitOf({ state, account }, code, share, term)
  const problem = amount === null ? 'Enter a number, like 100.'
    : !terms ? ''
      : amount < 10_000_000n ? 'The smallest loan is $1.'
        : terms.lock > held ? (limit >= 10_000_000n ? `With your ${titleOf(code)} this choice allows up to ${money(limit)}.` : `You need some ${titleOf(code)} first.`)
          : pool && amount > pool.cash ? `The pool has ${money(pool.cash)} to lend right now.`
            : ''
  const submit = (event) => {
    event.preventDefault()
    run('Borrowing…', () => borrow(wallet, asset, terms.lock, amount, term.days), `Done. ${money(amount)} is in your cash, to repay within ${term.days} days.`)
      .then((ok) => ok && setText(''))
  }

  return (
    <form className="trade-box" onSubmit={submit}>
      <Field id="borrow-amount" label="You borrow" sign value={text} onChange={setText} token={<Pill coin={<Coin code="USDC" />} label="USDC" />}
        hint={limit >= 10_000_000n ? `Up to ${money(limit)} against ${format(held)} ${titleOf(code)}` : `No ${titleOf(code)} to borrow against yet`}
        onMax={limit >= 10_000_000n ? () => setText(trim(decimal(limit - (limit % 100_000n)))) : undefined} />
      <span className="ask">For how long?</span>
      <div className="choices" role="radiogroup" aria-label="For how long">
        {TERMS.map((t) => (
          <button type="button" key={t.days} role="radio" aria-checked={term === t} onClick={() => setTerm(t)}>
            {t.days} days<small>{pool ? `${percent(pool.borrow_rate + Number(t.extra))} a year` : '—'}</small>
          </button>
        ))}
      </div>
      <span className="ask">How careful?</span>
      <div className="choices" role="radiogroup" aria-label="How careful">
        {CHOICES.map(([name, bps]) => (
          <button type="button" key={name} role="radio" aria-checked={share === bps} onClick={() => setShare(bps)}>
            {name}<small>{Number(bps) / 100}% of value</small>
          </button>
        ))}
      </div>
      <dl className="rows">
        <div><dt>One-off fee (0.5%)</dt><dd>{terms && !problem ? money(terms.fee) : '—'}</dd></div>
        <div><dt>Interest for {term.days} days, added now</dt><dd>{terms && !problem ? money(terms.interest) : '—'}</dd></div>
        <div><dt>Pool rate while you owe</dt><dd>{pool ? `${percent(pool.borrow_rate)} a year` : '—'}</dd></div>
        <div><dt>Units locked</dt><dd>{terms && !problem ? format(terms.lock) : '—'}</dd></div>
        <div><dt>Sold if price falls below</dt><dd>{terms && !problem ? <>{money(terms.sellBelow)} <small>({Math.max(0, Math.round(100 - Number(terms.sellBelow * 1000n / price) / 10))}% down)</small></> : '—'}</dd></div>
      </dl>
      <p className="note">
        Repay within {term.days} days. {GRACE_DAYS} days after that, anyone may repay it for you and take units worth 8% more than the debt.
        {loan?.debt > 0n && ' This also restarts the term for what you already owe.'} Repaying early does not return the term's interest.
      </p>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <button type="submit" className="primary large full" disabled={busy || !wallet || !terms || Boolean(problem)}>
        {!wallet ? 'Start free first' : !amount ? 'Enter amount' : 'Borrow'}
      </button>
    </form>
  )
}

/** Get cash against a fund you own, without selling it. */
export function Borrow(shared) {
  const { state, account, wallet, busy, run } = shared
  const local = useLocal()
  const [picked, setCode] = useState('')
  const [share, setShare] = useState(3500n)
  // Until the user picks, start on the fund they hold the most of.
  const worthHeld = (a) => (account?.assets[a.code].units ?? 0n) * (state?.quotes[a.code]?.value ?? 0n)
  const code = picked || market.assets.reduce((best, a) => (worthHeld(a) > worthHeld(best) ? a : best)).code
  const free = (of) => (account?.assets[of]?.units ?? 0n) - listed(account, of)
  const loans = market.assets.filter((a) => account?.loans?.[a.code]?.debt > 0n)

  return (
    <div className="view">
      <header>
        <h1>Borrow</h1>
        <p className="lead">Need money? Don't sell. Lock some of a fund, get dollars now, and have it back when you repay.</p>
      </header>

      <div className="deal main-first">
        <div className="deal-main">
          {loans.map((a) => {
            const mine = account.loans[a.code]
            const all = mine.debt + mine.debt / 1000n + 1n // interest keeps adding; the contract takes only what is owed
            return (
              <section className="panel loan" key={a.code} aria-label={`Your loan against ${titleOf(a.code)}`}>
                <h2>Your loan against {titleOf(a.code)}</h2>
                <dl className="rows">
                  <div><dt>You owe</dt><dd>{money(mine.debt)}{local(mine.debt) && <small> · {local(mine.debt)}</small>}</dd></div>
                  <div><dt>Repay by</dt><dd>{dueDate(mine.due)}{Number(mine.due) * 1000 < Date.now() && <span className="down"> · overdue</span>}</dd></div>
                  <div><dt>Locked until you repay</dt><dd>{format(mine.collateral)} units</dd></div>
                  <div><dt>Price now</dt><dd>{money(mine.price)}</dd></div>
                  <div><dt>Sold if the price falls below</dt><dd>{money(mine.close_price)}</dd></div>
                </dl>
                <button type="button" className="primary" disabled={busy || account.usdc < mine.debt}
                  onClick={() => run('Repaying…', () => repay(wallet, a, all < account.usdc ? all : account.usdc), 'Loan repaid. Your units are back.')}>
                  Repay all and unlock
                </button>
                {account.usdc < mine.debt && <p className="problem">You need {money(mine.debt - account.usdc)} more cash to repay it all.</p>}
              </section>
            )
          })}
          <section className="panel" aria-labelledby="against-title">
            <h2 id="against-title">1. Choose what to borrow against</h2>
            <ul className="items" role="radiogroup" aria-labelledby="against-title">
              {market.assets.map((a) => (
                <li key={a.code}>
                  <button type="button" role="radio" aria-checked={a.code === code} onClick={() => setCode(a.code)}>
                    <span className="cell"><Coin code={a.code} /><span><strong>{titleOf(a.code)}</strong><small>You have {format(free(a.code))} units</small></span></span>
                    <span className="end"><strong>{limitOf(shared, a.code, share, TERMS[1]) >= 10_000_000n ? money(limitOf(shared, a.code, share, TERMS[1])) : '—'}</strong><small>for 30 days</small></span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="note">No units yet? <a href="#/">Buy a fund first</a>.</p>
          </section>
          <section className="panel" aria-labelledby="how-title">
            <h2 id="how-title">How it works</h2>
            <ol className="steps">
              <li><strong>Lock</strong><span>Some of your units are held by the contract. They are still yours.</span></li>
              <li><strong>Get dollars</strong><span>The money lands in your cash at once. Interest builds while you owe.</span></li>
              <li><strong>Repay</strong><span>Pay back any time before your term ends and your units are unlocked.</span></li>
            </ol>
            <p className="note">
              If the price falls below the line shown, anyone may repay your loan and take units worth 8% more than the debt.
              The same can happen if a loan is still unpaid {GRACE_DAYS} days after its date. You keep the rest. The most you can ever borrow is {Number(MAX_BPS) / 100}% of the value.
            </p>
          </section>
        </div>

        <div className="deal-side">
          <StartBox {...shared} />
          {wallet && (
            <section className="panel deal-ticket" aria-labelledby="borrow-title">
              <h2 id="borrow-title">2. Borrow against {titleOf(code)}</h2>
              <BorrowBox {...shared} key={code} code={code} share={share} setShare={setShare} />
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
