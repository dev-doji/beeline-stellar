import { useState } from 'react'
import { Side, UNIT, format, percent, toUnits } from '../../shared/testnet.js'

const SIDES = {
  [Side.Sell]: { tab: 'Sell', amount: 'Fund tokens to sell', limit: 'Largest discount you accept', unit: 'tokens', step: 20 },
  [Side.Buy]: { tab: 'Buy', amount: 'USDC to spend', limit: 'Discount you want', unit: 'USDC', step: 4 }
}

export function OrderForm({ state: loaded, account, wallet, now, busy, send }) {
  const state = loaded?.round ? loaded : null
  const [side, setSide] = useState(Side.Sell)
  const [text, setText] = useState('')
  const [step, setStep] = useState(SIDES[Side.Sell].step)
  const words = SIDES[side]
  const existing = account?.orders.find((o) => o.n === state?.n && o.side === side)?.order
  const limit = existing ? existing.step : step

  const choose = (next) => {
    setSide(next)
    setStep(SIDES[next].step)
    setText('')
  }

  let amount = 0n
  let problem = ''
  if (text) {
    try {
      amount = toUnits(text)
      const have = account && (side === Side.Sell ? account.tokens : account.usdc)
      if (amount === 0n) problem = 'Enter an amount above zero.'
      else if (account && amount > have) problem = `You have ${format(have)} ${words.unit}.`
    } catch (error) {
      problem = error.message
    }
  }

  const nav = state?.preview.outcome.nav || state?.nav?.price
  const floor = nav ? (nav * BigInt(10_000 - limit * 5)) / 10_000n : 0n
  const empty = state && [...state.round.sells, ...state.round.buys].every((x) => x === 0n)
  const waiting = state && now >= Number(state.round.closes) && !empty

  const submit = async (event) => {
    event.preventDefault()
    const placed = side === Side.Sell
      ? await send('Placing your sell order…', 'sell', { from: wallet.address, units: amount, max_step: limit }, 'Your sell order is in.')
      : await send('Placing your buy order…', 'buy', { from: wallet.address, cash: amount, min_step: limit }, 'Your buy order is in.')
    if (placed) setText('')
  }

  return (
    <section className="panel order" aria-labelledby="order-title">
      <h2 id="order-title">Place an order</h2>
      <div className="tabs" role="group" aria-label="Order type">
        {[Side.Sell, Side.Buy].map((value) => (
          <button key={value} type="button" aria-pressed={side === value} onClick={() => choose(value)}>{SIDES[value].tab}</button>
        ))}
      </div>
      <form onSubmit={submit}>
        <label htmlFor="amount">{words.amount}</label>
        <input id="amount" inputMode="decimal" autoComplete="off" placeholder="0.00" value={text}
          aria-invalid={Boolean(problem)} aria-describedby="amount-problem" onChange={(e) => setText(e.target.value)} />
        <p id="amount-problem" className="problem">{problem}</p>

        <label htmlFor="limit">{words.limit}: <strong>{percent(limit)}</strong></label>
        <input id="limit" type="range" min="0" max="40" value={limit} disabled={Boolean(existing)}
          aria-valuetext={percent(limit)} onChange={(e) => setStep(Number(e.target.value))} />
        <p className="note">
          {existing
            ? `You already have ${format(existing.amount)} ${words.unit} in this round. More goes in at the same discount.`
            : side === Side.Sell ? 'The final discount can be smaller, never larger.' : 'You pay exactly this discount. A buy order cannot be cancelled.'}
        </p>

        {amount > 0n && !problem && floor > 0n && (
          <p className="summary">
            {side === Side.Sell
              ? `You lock ${text} tokens. Any that sell bring at least $${format(floor, 4)} each, up to $${format((amount * floor) / UNIT)} if all of them sell at that price. Unsold tokens come back.`
              : `You lock $${text}. It buys up to ${format((amount * UNIT) / floor)} tokens at $${format(floor, 4)} each. Unspent USDC comes back.`}
          </p>
        )}
        <button className="primary" disabled={busy || !wallet || !state || waiting || amount === 0n || Boolean(problem)}>
          {side === Side.Sell ? 'Sell in this round' : 'Buy in this round'}
        </button>
        {!wallet && <p className="note">Connect your wallet first.</p>}
        {wallet && waiting && <p className="note">This round has closed. Settle it to start the next one.</p>}
      </form>
    </section>
  )
}
