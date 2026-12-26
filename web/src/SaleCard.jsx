import { Side, call, format, payout } from '../../shared/testnet.js'
import { money } from './Markets.jsx'
import { useLocal } from './currency.js'
import { VOID_WAIT, finishSale, saleSaid, salesOf } from './sale.js'
import { market } from './useMarket.js'
import { titleOf } from './assets.js'

export function clock(seconds) {
  const left = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
}

/** A sale that is still going, shown at the top of every page until the money arrives. */
export function SaleCard({ wallet, state, account, now, busy, run }) {
  const local = useLocal()
  if (!wallet) return null
  const { waiting, ready } = salesOf(state, account)
  if (!waiting.length && !ready.length) return null
  const closes = Number(state?.round?.closes ?? 0)
  const open = waiting.length > 0 && now < closes
  const stopped = Boolean(state?.preview?.problem)
  const name = titleOf(market.assets[0].code)
  const selling = waiting.filter((o) => o.side === Side.Sell)
  const units = selling.reduce((all, o) => all + o.order.amount, 0n)
  const estimate = waiting.reduce((all, { side, order }) => {
    const owed = payout(state.preview.outcome, side, order.amount, order.step)
    return { usdc: all.usdc + owed.usdc, tokens: all.tokens + owed.tokens }
  }, { usdc: 0n, tokens: 0n })
  const finish = () => run('Finishing your sale…', () => finishSale({ wallet, state, waiting: open ? [] : waiting, ready, now }), saleSaid)

  return (
    <section className="box sale" aria-labelledby="sale-title">
      <h2 id="sale-title">{open ? `Selling ${format(units)} units of ${name}` : ready.length && !waiting.length ? 'Your sale has finished' : 'Finishing your sale'}</h2>
      {open && (
        <>
          <p className="total">{clock(closes - now)}</p>
          <p>
            {estimate.usdc > 0n
              ? <>left. You will get about <strong>{money(estimate.usdc)}</strong>{local(estimate.usdc) && ` (${local(estimate.usdc)})`}{estimate.tokens > 0n && <>, and {format(estimate.tokens)} units may come back unsold</>}.</>
              : 'left. Looking for a buyer. If none comes, your units come back to you.'}
          </p>
        </>
      )}
      {stopped && <p>Selling is paused while a price check fails. Your units are safe, and come back if it lasts {Math.round(VOID_WAIT / 60)} minutes.</p>}
      <p className="note">
        {wallet.local ? 'Nothing else to do. If you close this page, it finishes the next time you open Beeline.' : 'When the time is up, choose the button to get your money.'}
      </p>
      {(!wallet.local && !open) && <button className="primary large" disabled={busy} onClick={finish}>Get my money</button>}
      {open && selling.length > 0 && (
        <button disabled={busy} onClick={() => run('Cancelling your sale…', () => call(market.exit, 'cancel_sell', { from: wallet.address }, wallet), 'Sale cancelled. Your units are back.')}>
          Cancel the sale
        </button>
      )}
    </section>
  )
}
