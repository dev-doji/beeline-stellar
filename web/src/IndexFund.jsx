import { useState } from 'react'
import { UNIT, call, format, toUnits } from '../../shared/testnet.js'
import { money } from './Markets.jsx'
import { market } from './useMarket.js'
import { approve } from './wallet.js'
import { Coin } from './ui.jsx'

const assetFor = (token) => market.assets.find((a) => a.contract === token)

function read(text) {
  try {
    return text ? toUnits(text) : 0n
  } catch {
    return 0n
  }
}

/** What the index holds for each share, and swapping the stocks for shares and back. */
export function IndexFund({ state, account, wallet, busy, run }) {
  const [creating, setCreating] = useState(true)
  const [text, setText] = useState('')
  const unpriced = state?.parts?.some((p) => state.quotes[assetFor(p.token).code]?.value === undefined)
  if (!state?.parts || unpriced) return <p className="note">Loading the fund…</p>

  const parts = state.parts.map((part) => {
    const asset = assetFor(part.token)
    const price = state.quotes[asset.code]?.value
    return { ...part, asset, worth: price === undefined ? 0n : (part.per_share * price) / UNIT }
  })
  const total = parts.reduce((sum, p) => sum + p.worth, 0n)
  const shares = read(text)
  const locked = account ? parts.filter((p) => !account.assets[p.asset.code].approved) : []
  const fund = market.assets.find((a) => a.kind === 'index')
  const mine = account?.assets[fund.code]
  // Creating rounds up and redeeming rounds down, as the contract does.
  const amountOf = (p) => (p.per_share * shares + (creating ? UNIT - 1n : 0n)) / UNIT
  const short = creating
    ? parts.find((p) => account && account.assets[p.asset.code].units < amountOf(p))
    : mine && mine.units < shares
  const problem = !shares || !short ? '' : creating ? `You do not have enough ${short.asset.code}.` : `You have ${format(mine.units)} ${fund.code}.`
  const ready = wallet && mine?.approved && !locked.length && shares > 0n && !short

  const unlock = () => run('Unlocking the stocks…', async (report) => {
    if (!mine.approved) await approve(wallet, fund, report)
    for (const part of locked) await approve(wallet, part.asset, report)
  }, 'Unlocked. You can swap stocks and index shares now.')
  const submit = async (event) => {
    event.preventDefault()
    const done = await run(creating ? 'Creating index shares…' : 'Taking the stocks out…',
      () => call(market.index, creating ? 'create' : 'redeem', { who: wallet.address, shares }, wallet),
      creating ? 'Done. The index shares are in your wallet.' : 'Done. The stocks are back in your wallet.')
    if (done) setText('')
  }

  return (
    <>
      <p className="note">
        One {fund.code} is backed by these tokens, held by the fund's contract. The mix is fixed and nobody can take them out without handing {fund.code} back.
      </p>
      <ul className="mix">
        {parts.map((p) => {
          const weight = total ? Number((p.worth * 1000n) / total) / 10 : 0
          return (
            <li key={p.token}>
              <a href={`#/asset/${p.asset.code}`}>
                <Coin code={p.asset.code} />
                <span className="who"><strong>{p.asset.code}</strong><small className="note">{format(p.per_share, 4)} per share · {money(p.worth)}</small></span>
                <span className="weight"><strong>{weight.toFixed(1)}%</strong><span className="meter"><i style={{ width: `${weight}%` }} /></span></span>
              </a>
            </li>
          )
        })}
      </ul>

      <form className="box swap-form" onSubmit={submit}>
        <h2>Swap with the fund</h2>
        <div className="tabs" role="group" aria-label="Direction">
          <button type="button" aria-pressed={creating} onClick={() => setCreating(true)}>Stocks into {fund.code}</button>
          <button type="button" aria-pressed={!creating} onClick={() => setCreating(false)}>{fund.code} into stocks</button>
        </div>
        <label htmlFor="shares">{fund.code} shares</label>
        <input id="shares" inputMode="decimal" autoComplete="off" placeholder="0.00" value={text} onChange={(e) => setText(e.target.value)} />
        {shares > 0n && (
          <p className="note">
            You {creating ? 'put in' : 'receive'} {parts.map((p) => `${format(amountOf(p), 4)} ${p.asset.code}`).join(', ')}.
          </p>
        )}
        <p className="problem">{problem}</p>
        {wallet && account && (locked.length > 0 || !mine.approved) ? (
          <>
            <p className="note">First unlock the stocks inside. Your wallet asks about each one.</p>
            <button type="button" className="primary" disabled={busy} onClick={unlock}>Unlock the stocks</button>
          </>
        ) : (
          <button className="primary large" disabled={busy || !ready}>{creating ? `Create ${fund.code}` : 'Take the stocks out'}</button>
        )}
        {!wallet && <p className="note">Connect your wallet first.</p>}
      </form>
    </>
  )
}
