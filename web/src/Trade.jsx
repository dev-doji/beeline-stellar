import { cancelOperation, format, submit } from '../../shared/testnet.js'
import { titleOf } from './assets.js'
import { money } from './Markets.jsx'

export function OrderBook({ quote }) {
  const side = (levels, title, empty) => (
    <table>
      <caption>{title}</caption>
      <thead><tr><th scope="col">Price</th><th scope="col">Units</th></tr></thead>
      <tbody>
        {levels.slice(0, 6).map((level, i) => (
          <tr key={i}><td>{format(level.price, 4)}</td><td>{format(level.amount)}</td></tr>
        ))}
        {levels.length === 0 && <tr><td colSpan="2" className="note">{empty}</td></tr>}
      </tbody>
    </table>
  )
  return (
    <div className="book">
      {!quote && <p className="note">Loading…</p>}
      {quote && (
        <div>
          {side(quote.book.asks, 'People selling', 'No one is selling yet.')}
          {side(quote.book.bids, 'People buying', 'No one is buying yet.')}
        </div>
      )}
    </div>
  )
}

/** The account's open offers, for one asset or all of them. */
export function Offers({ code, account, wallet, busy, run }) {
  if (!wallet) return null
  const mine = (account?.offers ?? []).filter((o) => !code || o.asset.code === code)
  const cancel = (offer) => run('Cancelling your offer…', () => submit(wallet, [cancelOperation(offer)]), 'Your offer is cancelled.')
  return (
    <section className="orders" aria-labelledby="offers-title">
      <h2 id="offers-title">Waiting for your price</h2>
      {!account && <p className="note">Loading…</p>}
      {account && mine.length === 0 && <p className="note">Nothing waiting. If you set your own price, it waits here until someone agrees.</p>}
      <ul>
        {mine.map((offer) => (
          <li key={offer.id}>
            <article>
              <h3>{offer.side === 'buy' ? 'Buying' : 'Selling'} {titleOf(offer.asset.code)}</h3>
              <p>{format(offer.amount)} units left, at {money(offer.each, 4)} each.</p>
              <button disabled={busy} onClick={() => cancel(offer)}>Cancel offer</button>
            </article>
          </li>
        ))}
      </ul>
    </section>
  )
}
