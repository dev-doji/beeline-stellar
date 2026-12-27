import { format } from '../../shared/testnet.js'
import { REAL } from './assets.js'
import { yearChange } from './Insights.jsx'
import { worthOf } from './money.js'
import { RealFunds } from './RealFunds.jsx'
import { Coin } from './ui.jsx'
import { market } from './useMarket.js'

export const money = (units, decimals = 2) => (units === undefined || units === null ? '—' : `$${format(units, decimals)}`)

export function Markets({ state, account }) {
  const { worth } = worthOf(state, account)
  return (
    <div className="view">
      <header>
        <h1>Stock funds</h1>
        <p className="lead">A fund is one thing you buy that holds many companies. Tap one to see how it has done and buy it.</p>
      </header>
      <div className="pick">
        {market.assets.map(({ code }) => {
          const change = yearChange(code)
          const units = account?.assets[code]?.units
          return (
            <a key={code} href={`#/asset/${code}`}>
              <Coin code={code} />
              <span><strong>{REAL[code].title}</strong><small>{units ? `You have ${money(worth(code))}` : 'You have none'}</small></span>
              <span className="end">
                <strong>{money(state?.quotes[code]?.value, 2)}</strong>
                <small className={change >= 0 ? 'up' : 'down'}>{(change >= 0 ? '+' : '−') + Math.abs(change).toFixed(1)}% in a year</small>
              </span>
            </a>
          )
        })}
      </div>
      <RealFunds />
    </div>
  )
}
