import { Side, Status, format, payout, percent, summary } from '../../shared/testnet.js'

export function Orders({ state, account, wallet, now, busy, send }) {
  if (!wallet) return null
  const orders = account?.orders ?? []
  return (
    <section className="panel orders" aria-labelledby="orders-title">
      <h2 id="orders-title">Your exit rounds</h2>
      {account && orders.length === 0 && <p className="note">None yet. When you join an exit round, the result is kept here.</p>}
      {!account && <p className="note">Loading…</p>}
      <ul>
        {orders.map((entry) => (
          <li key={entry.key}>
            {entry.receipt
              ? <Receipt entry={entry} wallet={wallet} busy={busy} send={send} />
              : <Waiting entry={entry} state={state} now={now} wallet={wallet} busy={busy} send={send} />}
          </li>
        ))}
      </ul>
    </section>
  )
}

const title = ({ n, side }) => `Round ${n}: ${side === Side.Sell ? 'selling' : 'buying'}`

function Waiting({ entry, state, now, wallet, busy, send }) {
  const { side, order } = entry
  const { outcome, problem } = state.preview
  const estimate = payout(outcome, side, order.amount, order.step)
  const open = now < Number(state.round.closes)
  const selling = side === Side.Sell
  return (
    <article>
      <h3>{title(entry)} <span className="tag">{open ? 'Open' : 'Ended'}</span></h3>
      <p>
        {selling
          ? `${format(order.amount)} units, taking up to ${percent(order.step)} less than today's value.`
          : `$${format(order.amount)}, at ${percent(order.step)} below value.`}
      </p>
      {!problem && (
        <p className="note">
          {selling
            ? `If it ended now: $${format(estimate.usdc)}, and ${format(estimate.tokens)} units back.`
            : `If it ended now: ${format(estimate.tokens)} units, and $${format(estimate.usdc)} back.`}
        </p>
      )}
      {selling && open && (
        <button disabled={busy} onClick={() => send('Taking your units back…', 'cancel_sell', { from: wallet.address }, 'You left the round. Your units are back.')}>
          Leave the round
        </button>
      )}
    </article>
  )
}

function Receipt({ entry, wallet, busy, send }) {
  const { n, side, order, round, receipt } = entry
  const selling = side === Side.Sell
  const cancelled = round.status === Status.Void
  const traded = selling ? order.amount - receipt.tokens : receipt.tokens
  const spent = selling ? receipt.usdc : order.amount - receipt.usdc
  const all = summary(round.outcome)
  const collect = () =>
    send('Sending you the result…', 'collect', { round: n, owner: wallet.address, side }, 'Done. It is in your account.')
  const state = order.collected ? 'Finished' : 'Ready'
  return (
    <article>
      <h3>{title(entry)} <span className={order.collected ? 'tag' : 'tag ready'}>{state}</span></h3>
      {cancelled && <p>This round was cancelled because a price check failed. Everything comes back.</p>}
      {!cancelled && traded === 0n && <p>Nobody bought at your price. Everything comes back.</p>}
      <dl className="receipt">
        {traded > 0n && (
          <>
            <div><dt>{selling ? 'Sold' : 'Bought'}</dt><dd>{format(traded)} units</dd></div>
            <div><dt>{selling ? 'You receive' : 'You paid'}</dt><dd>${format(spent)}</dd></div>
            <div>
              <dt>{selling ? 'Price, same for every seller' : 'Your discount'}</dt>
              <dd>{selling ? `$${format(all.price, 4)} (${all.discountPercent.toFixed(2)}% off)` : percent(order.step)}</dd>
            </div>
          </>
        )}
        <div>
          <dt>Came back</dt>
          <dd>{selling ? `${format(receipt.tokens)} units` : `$${format(receipt.usdc)}`}</dd>
        </div>
      </dl>
      {!order.collected && <button className="primary" disabled={busy} onClick={collect}>Get it</button>}
    </article>
  )
}
