import { Side, call, format, payout, read } from '../../shared/testnet.js'
import { money } from './Markets.jsx'
import { OrderForm } from './OrderForm.jsx'
import { Orders } from './Orders.jsx'
import { RoundPanel, clock } from './RoundPanel.jsx'
import { StartBox } from './StartBox.jsx'
import { market } from './useMarket.js'

const STEPS = ['Choose how much', 'Wait for the round', 'Get your money']

/**
 * An exit round, one step at a time. The step comes from what is on the chain, so leaving the page
 * and coming back carries on from the same place.
 */
export function ExitRound(shared) {
  const { state, account, wallet, title, now, busy, run, addBuyer } = shared
  const round = state?.round
  const orders = account?.orders ?? []
  const waiting = round ? orders.filter((o) => o.n === state.n) : []
  const ready = orders.filter((o) => o.receipt && !o.order.collected)
  const closed = round && now >= Number(round.closes)
  const hasOrders = round && [...round.sells, ...round.buys].some((x) => x > 0n)
  const stopped = Boolean(round && state.preview.problem)
  const step = ready.length ? 2 : waiting.length ? 1 : 0
  const nobody = round && round.buys.every((x) => x === 0n)

  const collect = (list) => async () => {
    let last
    let [cash, units] = [0n, 0n]
    for (const { n, side } of list) {
      const order = { round: n, owner: wallet.address, side }
      const owed = await read(market.exit, 'receipt', order)
      last = await call(market.exit, 'collect', order, wallet)
      cash += owed.usdc
      units += owed.tokens
    }
    const selling = list.length === 1 && list[0].side === Side.Sell
    return { hash: last.hash, text: selling && cash === 0n
      ? `Nobody bought at your price, so all ${format(units)} units are back in your account.`
      : `Done. You received ${[cash > 0n && money(cash), units > 0n && `${format(units)} units`].filter(Boolean).join(' and ')}.` }
  }
  const said = (result) => result?.text ?? 'The old round is finished. You can start a new one.'
  /** Close the round, then hand over what it owes this person, in one tap. */
  const finish = () => run('Working out one price for everyone…', async (report) => {
    try {
      await call(market.exit, 'settle', {}, wallet)
    } catch (error) {
      if (error.code !== 1007) throw error // someone else finished it first
    }
    if (!waiting.length) return null
    report('Sending you the result…')
    return collect(waiting)()
  }, said)

  const outcome = waiting.map(({ side, order }) => payout(state.preview.outcome, side, order.amount, order.step))
  const cash = outcome.reduce((sum, o) => sum + o.usdc, 0n)
  const units = outcome.reduce((sum, o) => sum + o.tokens, 0n)

  return (
    <div className="view">
      <header>
        <h1>Exit round</h1>
        <p className="lead">When many people want to sell {title} at once, sell together. Being first gives no advantage: every accepted seller gets the same price.</p>
      </header>

      <StartBox {...shared} />

      <ol className="progress" aria-label="Steps">
        {STEPS.map((label, i) => (
          <li key={label} className={i < step ? 'past' : ''} aria-current={i === step ? 'step' : undefined}><span>{i + 1}</span>{label}</li>
        ))}
      </ol>

      {!round && <section className="panel">Loading the round…</section>}

      {ready.length > 0 && (
        <section className="box approve">
          <div><h2>Your result is ready</h2><p>Take your money, and any units that did not sell.</p></div>
          <button className="primary large" disabled={busy} onClick={() => run('Sending you the result…', collect(ready), said)}>Get my money</button>
        </section>
      )}

      {waiting.length > 0 && !closed && (
        <section className="box now">
          <p className="label">The round ends in</p>
          <p className="total">{clock(Number(round.closes) - now)}</p>
          {nobody ? (
            <>
              <p><strong>Nobody is buying yet.</strong> If nobody comes, you get everything back.</p>
              <button className="primary large" disabled={busy} onClick={addBuyer}>{busy ? 'One moment…' : 'Add a test buyer'}</button>
              <p className="note">You are trying this alone, so we can bring in a second test account with $1,000.</p>
            </>
          ) : (
            <p>If it ended now, you would get <strong>{money(cash)}</strong>{units > 0n && <> and <strong>{format(units)} units</strong></>}. You can leave this page and come back.</p>
          )}
        </section>
      )}

      {closed && hasOrders && (
        <section className="box approve">
          <div>
            <h2>{waiting.length ? 'The round has ended' : 'The last round has ended'}</h2>
            <p>{stopped ? 'It is paused, because a price check did not pass. See the details below.'
              : waiting.length ? 'Finish it to get your result.' : 'Finish it, then you can start a new one.'}</p>
          </div>
          <button className="primary large" disabled={busy || !wallet || stopped} onClick={finish}>
            {busy ? 'One moment…' : waiting.length ? 'Finish and get my money' : 'Finish the last round'}
          </button>
        </section>
      )}

      {round && !waiting.length && !(closed && hasOrders) && <OrderForm {...shared} />}

      {wallet && round && orders.length > 0 && <Orders {...shared} />}
      {round && (
        <details className="more-info" open={stopped || undefined}>
          <summary>Round details</summary>
          <RoundPanel {...shared} />
          {waiting.length > 0 && !closed && <OrderForm {...shared} />}
        </details>
      )}
    </div>
  )
}
