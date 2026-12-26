import { useState } from 'react'
import { Side, UNIT, format, percent, toUnits } from '../../shared/testnet.js'

const SIDES = {
  [Side.Sell]: { tab: 'Sell', amount: 'How many units do you want to sell?', limit: 'Lowest price you will take', unit: 'units', step: 20 },
  [Side.Buy]: { tab: 'Buy', amount: 'How much do you want to spend, in dollars?', limit: 'Price you will pay', unit: 'in cash', step: 4 }
}

export function OrderForm({ state: loaded, account, wallet, now, busy, send, start }) {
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
      ? await send('Joining the round…', 'sell', { from: wallet.address, units: amount, max_step: limit }, 'You are in the round.')
      : await send('Joining the round…', 'buy', { from: wallet.address, cash: amount, min_step: limit }, 'You are in the round.')
    if (placed) setText('')
  }

  return (
    <section className="panel order" aria-labelledby="order-title">
      <h2 id="order-title">Join the round</h2>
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

        <label htmlFor="limit">{words.limit}: <strong>{floor > 0n ? `$${format(floor)} each` : '…'}</strong> <span className="note">({percent(limit)} below today's value)</span></label>
        <input id="limit" type="range" min="0" max="40" value={limit} disabled={Boolean(existing)}
          aria-valuetext={percent(limit)} onChange={(e) => setStep(Number(e.target.value))} />
        <p className="note">
          {existing
            ? `You already have ${format(existing.amount)} ${words.unit} in this round. Anything you add uses the same price.`
            : side === Side.Sell ? 'You may get more than this, never less.' : 'You pay this price or nothing. You cannot take a buy order back.'}
        </p>

        {amount > 0n && !problem && floor > 0n && (
          <p className="summary">
            {side === Side.Sell
              ? `If all ${text} units sell, you get at least $${format((amount * floor) / UNIT)}. Any that do not sell come back to you.`
              : `You can get up to ${format((amount * UNIT) / floor)} units. Money that is not spent comes back to you.`}
          </p>
        )}
        {!wallet && <button type="button" className="primary large" disabled={busy} onClick={start}>{busy ? 'One moment…' : 'Start free to join'}</button>}
        {wallet && <button className="primary large" disabled={busy || !state || waiting || amount === 0n || Boolean(problem)}>
          {busy ? 'One moment…' : side === Side.Sell ? 'Sell in this round' : 'Buy in this round'}
        </button>}
        <p className="note">A round lasts up to 5 minutes. Your {side === Side.Sell ? 'units are' : 'money is'} held by the contract until it ends.</p>
      </form>
    </section>
  )
}
