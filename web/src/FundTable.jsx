import { format } from '../../shared/testnet.js'
import { REAL } from './assets.js'
import { yearChange } from './Insights.jsx'
import { money } from './Markets.jsx'
import { worthOf } from './money.js'
import { market } from './useMarket.js'
import { Coin } from './ui.jsx'

/** Every fund side by side, the way a trading desk lists them. */
export function FundTable({ state, account, selected }) {
  const { worth } = worthOf(state, account)
  return (
    <section className="panel funds" aria-labelledby="funds-title">
      <h2 id="funds-title">Stock funds</h2>
      <div className="scroll">
        <table>
          <thead><tr><th scope="col">Fund</th><th scope="col">Price</th><th scope="col">Past year</th><th scope="col">You have</th><th scope="col"><span className="hidden">Open</span></th></tr></thead>
          <tbody>
            {market.assets.map(({ code }) => {
              const change = yearChange(code)
              const units = account?.assets[code]?.units
              return (
                <tr key={code} aria-current={selected === code ? 'true' : undefined}>
                  <td><span className="cell"><Coin code={code} /><strong>{REAL[code].title}</strong></span></td>
                  <td>{money(state?.quotes[code]?.value, 2)}</td>
                  <td className={change >= 0 ? 'up' : 'down'}>{(change >= 0 ? '+' : '−') + Math.abs(change).toFixed(1)}%</td>
                  <td>{units ? <>{money(worth(code))}<small>{format(units)} units</small></> : '—'}</td>
                  <td><a className="open" href={`#/asset/${code}`} aria-label={`Trade ${REAL[code].title}`}>Trade</a></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
