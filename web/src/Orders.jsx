import { Side, Status, format, payout, percent, summary } from '../../shared/testnet.js'

export function Orders({ state, account, wallet, now, busy, send }) {
  if (!wallet) return null
  const orders = account?.orders ?? []
  return (
    <section className="panel orders" aria-labelledby="orders-title">
      <h2 id="orders-title">Your exit orders</h2>
      {account && orders.length === 0 && <p className="note">None yet. Your exit orders and receipts will appear here.</p>}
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

const title = ({ n, side }) => `Round ${n}: ${side === Side.Sell ? 'sell' : 'buy'}`

function Waiting({ entry, state, now, wallet, busy, send }) {
  const { side, order } = entry
  const { outcome, problem } = state.preview
  const estimate = payout(outcome, side, order.amount, order.step)
  const open = now < Number(state.round.closes)
  const selling = side === Side.Sell
  return (
    <article>
      <h3>{title(entry)} <span className="tag">{open ? 'Open' : 'Waiting to settle'}</span></h3>
      <p>
        {selling
          ? `${format(order.amount)} tokens, accepting up to ${percent(order.step)} off.`
          : `$${format(order.amount)}, wanting ${percent(order.step)} off.`}
      </p>
      {!problem && (
        <p className="note">
          {selling
            ? `If it settled now: $${format(estimate.usdc)}, and ${format(estimate.tokens)} tokens back.`
            : `If it settled now: ${format(estimate.tokens)} tokens, and $${format(estimate.usdc)} back.`}
        </p>
      )}
      {selling && open && (
        <button disabled={busy} onClick={() => send('Cancelling your order…', 'cancel_sell', { from: wallet.address }, 'Your sell order is cancelled.')}>
          Cancel order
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
    send('Collecting…', 'collect', { round: n, owner: wallet.address, side }, 'Collected. It is in your wallet.')
  const state = order.collected ? 'Collected' : 'Ready to collect'
  return (
    <article>
      <h3>{title(entry)} <span className={order.collected ? 'tag' : 'tag ready'}>{state}</span></h3>
      {cancelled && <p>This round was cancelled because a price check failed. Everything comes back.</p>}
      {!cancelled && traded === 0n && <p>Nothing traded within your limit. Everything comes back.</p>}
      <dl className="receipt">
        {traded > 0n && (
          <>
            <div><dt>{selling ? 'Sold' : 'Bought'}</dt><dd>{format(traded)} tokens</dd></div>
            <div><dt>{selling ? 'You receive' : 'You paid'}</dt><dd>${format(spent)}</dd></div>
            <div>
              <dt>{selling ? 'Price, same for every seller' : 'Your discount'}</dt>
              <dd>{selling ? `$${format(all.price, 4)} (${all.discountPercent.toFixed(2)}% off)` : percent(order.step)}</dd>
            </div>
          </>
        )}
        <div>
          <dt>Returned</dt>
          <dd>{selling ? `${format(receipt.tokens)} tokens` : `$${format(receipt.usdc)}`}</dd>
        </div>
      </dl>
      {!order.collected && <button className="primary" disabled={busy} onClick={collect}>Collect</button>}
    </article>
  )
}
