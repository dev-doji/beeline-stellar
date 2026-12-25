import { format } from '../../shared/testnet.js'
import { RealFunds } from './RealFunds.jsx'
import { market } from './useMarket.js'
import { Coin } from './ui.jsx'

export const money = (units, decimals = 2) => (units === undefined || units === null ? '—' : `$${format(units, decimals)}`)

export function Markets({ state, account }) {
  return (
    <div className="view">
      <header>
        <h1>Stock funds</h1>
        <p className="lead">A trading desk for holders of tokenized stock funds on Stellar. Buy and sell with USDC at any hour. When many want out at once, an exit round gives them one price.</p>
      </header>
      <ul className="assets">
        {market.assets.map((asset) => {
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
                <span className="tag">{asset.contract === market.fund ? 'Stock fund · exit rounds' : 'Stock fund'}</span>
                <dl className="facts">
                  <div><dt>Price</dt><dd>{money(quote?.value, 2)}</dd></div>
                  <div><dt>Buy at</dt><dd>{money(quote?.book.asks[0]?.price, 2)}</dd></div>
                  <div><dt>Sell at</dt><dd>{money(quote?.book.bids[0]?.price, 2)}</dd></div>
                  <div><dt>You hold</dt><dd>{held ? format(held.units) : '—'}</dd></div>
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
