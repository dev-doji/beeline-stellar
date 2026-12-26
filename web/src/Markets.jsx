import { format } from '../../shared/testnet.js'
import { REAL } from './assets.js'
import { yearChange } from './Insights.jsx'
import { RealFunds } from './RealFunds.jsx'
import { market } from './useMarket.js'
import { Coin } from './ui.jsx'

export const money = (units, decimals = 2) => (units === undefined || units === null ? '—' : `$${format(units, decimals)}`)

export function Markets({ state, account }) {
  return (
    <div className="view">
      <header>
        <h1>Stock funds</h1>
        <p className="lead">A fund is one thing you buy that holds many companies. Choose one to see how it has done.</p>
      </header>
      <ul className="assets">
        {market.assets.map(({ code }) => {
          const change = yearChange(code)
          return (
            <li key={code} className="panel">
              <a href={`#/asset/${code}`}>
                <Coin code={code} />
                <span className="who">
                  <strong>{REAL[code].title}</strong>
                  <span className="note">{REAL[code].about}</span>
                </span>
                <dl className="facts three">
                  <div><dt>Price</dt><dd>{money(state?.quotes[code]?.value, 2)}</dd></div>
                  <div><dt>Past year</dt><dd>{(change >= 0 ? '+' : '−') + Math.abs(change).toFixed(1)}%</dd></div>
                  <div><dt>You have</dt><dd>{account ? `${format(account.assets[code].units)} units` : '—'}</dd></div>
                </dl>
              </a>
            </li>
          )
        })}
      </ul>
      <RealFunds />
    </div>
  )
}
