import { useEffect, useState } from 'react'
import { HORIZON_URL } from '../../shared/testnet.js'
import { titleOf } from './assets.js'
import { Coin } from './ui.jsx'

const FILTERS = [['all', 'All'], ['in', 'Received'], ['out', 'Sent']]
const when = (time) => new Date(time).toLocaleString('en', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const amount = (text) => Number(text).toLocaleString('en', { maximumFractionDigits: 4 })

/** Turn Stellar's account effects into rows of money and assets moving. */
function rowsOf(records) {
  const moved = new Set()
  const rows = []
  const row = (record, key, direction, type, code, value) => rows.push({
    key: `${record.id}-${key}`, operation: BigInt(record.id.split('-')[0]).toString(), time: record.created_at, direction, type, code: code ?? 'XLM', value
  })
  for (const r of records) {
    if (r.type !== 'account_credited' && r.type !== 'account_debited') continue
    moved.add(r.id.split('-')[0])
    const coming = r.type === 'account_credited'
    row(r, 'm', coming ? 'in' : 'out', coming ? 'Received' : 'Sent', r.asset_code, r.amount)
  }
  for (const r of records) {
    // Someone took this account's offer: the effects are only listed as a trade.
    if (r.type !== 'trade' || moved.has(r.id.split('-')[0])) continue
    row(r, 'sold', 'out', 'Offer filled', r.sold_asset_code, r.sold_amount)
    row(r, 'bought', 'in', 'Offer filled', r.bought_asset_code, r.bought_amount)
  }
  return rows.sort((a, b) => b.time.localeCompare(a.time))
}

/** The wallet's recent transactions, read from Stellar testnet. */
export function History({ wallet, account }) {
  const [rows, setRows] = useState(null)
  const [failed, setFailed] = useState(false)
  const [filter, setFilter] = useState('all')
  // Read again whenever a balance changes.
  const balances = account ? [account.usdc, ...Object.values(account.assets).map((a) => a.units)].join() : ''

  useEffect(() => {
    if (!wallet) return setRows(null)
    let stopped = false
    fetch(`${HORIZON_URL}/accounts/${wallet.address}/effects?order=desc&limit=100`)
      .then((response) => (response.status === 404 ? { _embedded: { records: [] } } : response.ok ? response.json() : Promise.reject(new Error(response.statusText))))
      .then((body) => {
        if (stopped) return
        setRows(rowsOf(body._embedded.records))
        setFailed(false)
      })
      .catch(() => !stopped && setFailed(true))
    return () => { stopped = true }
  }, [wallet, balances])

  const shown = (rows ?? []).filter((r) => filter === 'all' || r.direction === filter).slice(0, 12)
  return (
    <section className="panel history" aria-labelledby="history-title">
      <div className="head">
        <h2 id="history-title">What you have done</h2>
        <div className="ranges" role="group" aria-label="Show">
          {FILTERS.map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}
        </div>
      </div>
      {!wallet ? <p className="note">Start to see what you have done.</p>
        : failed ? <p className="note">Your history could not be loaded just now.</p>
          : !rows ? <p className="note">Loading…</p>
            : !shown.length ? <p className="note">Nothing here yet.</p>
              : (
                <div className="scroll">
                  <table>
                    <thead><tr><th scope="col">What</th><th scope="col">Type</th><th scope="col">Date</th><th scope="col">Receipt</th><th scope="col">Amount</th></tr></thead>
                    <tbody>
                      {shown.map((r) => (
                        <tr key={r.key}>
                          <td><span className="cell"><Coin code={r.code} />{titleOf(r.code)}</span></td>
                          <td>{r.type}</td>
                          <td>{when(r.time)}</td>
                          <td><a href={`https://stellar.expert/explorer/testnet/op/${r.operation}`} target="_blank" rel="noreferrer" aria-label={`Receipt for ${titleOf(r.code)}, ${when(r.time)}`}>View</a></td>
                          <td className={r.direction === 'in' ? 'up' : 'down'}>{r.direction === 'in' ? '+' : '−'}{r.code === 'USDC' ? '$' : ''}{amount(r.value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
    </section>
  )
}
