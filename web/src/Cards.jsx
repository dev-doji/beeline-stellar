import { UNIT, format } from '../../shared/testnet.js'
import { money } from './Markets.jsx'
import { market } from './useMarket.js'
import { Coin } from './ui.jsx'

const SLICES = ['#f5a524', '#5b8def', '#00e364', '#6b716e']

/** What one holding is worth, once both its price and the wallet are known. */
export function worthOf(state, account, code) {
  const value = state?.quotes[code]?.value
  const units = account?.assets[code]?.units
  return value !== undefined && units !== undefined ? (units * value) / UNIT : undefined
}

/** The top row: the balance and how it is split, then a card for every asset. */
export function Cards({ state, account, wallet, selected, busy, getMoney, connect, onTrade }) {
  const held = account && state
    ? [['USDC', account.usdc], ...market.assets.map((a) => [a.code, worthOf(state, account, a.code) ?? 0n])].filter(([, v]) => v > 0n)
    : []
  held.sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : 0))
  const total = account && state ? held.reduce((sum, [, v]) => sum + v, 0n) : undefined
  const slices = held.slice(0, 3)
  const rest = held.slice(3).reduce((sum, [, v]) => sum + v, 0n)
  if (rest > 0n) slices.push(['Other', rest])
  const share = (value) => (total ? Number((value * 1000n) / total) / 10 : 0)

  return (
    <section className="cards" aria-label="Balance and assets">
      <article className="card balance">
        <p className="card-title">Balance <span>USD</span></p>
        <p className="total">{money(total)}</p>
        <div className="split" aria-hidden="true">
          {slices.map(([code, value], i) => <i key={code} style={{ width: `${share(value)}%`, background: SLICES[i] }} />)}
        </div>
        <ul className="legend">
          {slices.map(([code, value], i) => (
            <li key={code}><i style={{ background: SLICES[i] }} />{code} <span>{Math.round(share(value))}%</span></li>
          ))}
          {!slices.length && <li className="note">{wallet ? 'Nothing held yet' : 'Connect to see your balance'}</li>}
        </ul>
        <button className="primary" disabled={busy} onClick={wallet ? getMoney : connect}>{wallet ? 'Get test money' : 'Connect wallet'}</button>
      </article>

      <ul className="strip">
        {market.assets.map((asset) => {
          const units = account?.assets[asset.code]?.units
          const isFund = asset.contract === market.fund
          return (
            <li key={asset.code} className="card asset" aria-current={selected === asset.code ? 'true' : undefined}>
              <a className="card-title" href={`#/asset/${asset.code}`}>
                <Coin code={asset.code} />{asset.code}<span>{asset.region === 'MIX' ? 'Index' : asset.region}</span>
              </a>
              <p className="units">{units === undefined ? '—' : format(units)}</p>
              <p className="note">{money(worthOf(state, account, asset.code))}</p>
              <p className="price"><span>Price</span> {money(state?.quotes[asset.code]?.value, 4)}</p>
              <div className="actions">
                <button onClick={() => onTrade(asset.code, true)}>Buy</button>
                <button onClick={() => onTrade(asset.code, false)}>Sell</button>
                {isFund && <a className="button" href={`#/asset/${asset.code}/exit`}>Exit</a>}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
