import { format } from '../../shared/testnet.js'
import { market } from './useMarket.js'
import { Coin } from './ui.jsx'

export const money = (units, decimals = 2) => (units === undefined || units === null ? '—' : `$${format(units, decimals)}`)

export const REGIONS = [['MIX', 'Index fund'], ['US', 'United States'], ['NG', 'Nigeria']]

export function Markets({ state, account }) {
  return (
    <div className="view">
      <header>
        <h1>Markets</h1>
        <p className="lead">Buy and sell tokenized assets with USDC on Stellar. Funds also have exit rounds, where every seller gets the same price.</p>
      </header>
      {REGIONS.map(([region, title]) => (
      <section key={region} aria-label={title}>
      <h2 className="region">{title}</h2>
      <ul className="assets">
        {market.assets.filter((a) => a.region === region).map((asset) => {
          const quote = state?.quotes[asset.code]
          const held = account?.assets[asset.code]
          return (
            <li key={asset.code} className="panel">
              <a href={`#/asset/${asset.code}`}>
                <Coin code={asset.code} />
                <span className="who">
                  <strong>{asset.code}</strong>
                  <span className="note">{asset.name}</span>
                </span>
                <span className="tag">{{ fund: 'Treasury fund · exit rounds', equity: 'Stock fund', bills: 'Treasury bill fund', index: 'Index fund', stock: 'Stock token' }[asset.kind]}</span>
                <dl className="facts">
                  <div><dt>Value</dt><dd>{money(quote?.value, 4)}</dd></div>
                  <div><dt>Buy at</dt><dd>{money(quote?.book.asks[0]?.price, 4)}</dd></div>
                  <div><dt>Sell at</dt><dd>{money(quote?.book.bids[0]?.price, 4)}</dd></div>
                  <div><dt>You hold</dt><dd>{held ? format(held.units) : '—'}</dd></div>
                </dl>
              </a>
            </li>
          )
        })}
      </ul>
      </section>
      ))}
    </div>
  )
}
