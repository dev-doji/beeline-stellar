import { OrderForm } from './OrderForm.jsx'
import { Orders } from './Orders.jsx'
import { RoundPanel } from './RoundPanel.jsx'
import { Offers, OrderBook, TradeForm } from './Trade.jsx'
import { money } from './Markets.jsx'
import { market } from './useMarket.js'

export function Asset({ asset, tab, ...shared }) {
  const { state, account, wallet, busy, getApproved } = shared
  const quote = state?.quotes[asset.code]
  const held = account?.assets[asset.code]
  const exit = asset.contract === market.fund && tab === 'exit'
  const approved = held?.approved
  return (
    <main className="one">
      <header>
        <p className="note"><a href="#/">All markets</a></p>
        <h1>{asset.code}</h1>
        <p className="lead">{asset.name}. Published value {money(quote?.value, 4)} (stand-in).</p>
      </header>

      {asset.contract === market.fund && (
        <nav className="tabs" aria-label="Ways to trade">
          <a href={`#/asset/${asset.code}`} aria-current={exit ? undefined : 'page'}>Trade now</a>
          <a href={`#/asset/${asset.code}/exit`} aria-current={exit ? 'page' : undefined}>Exit round</a>
        </nav>
      )}

      {wallet && account && !approved && (
        <section className="panel approve">
          <p>Only approved accounts can hold {asset.code}, as with regulated tokens. On testnet approval is free and instant.</p>
          <button className="primary" disabled={busy} onClick={() => getApproved(asset)}>Get approved</button>
        </section>
      )}

      {exit ? (
        <div className="columns">
          {state ? <RoundPanel {...shared} /> : <section className="panel">Loading the round…</section>}
          <OrderForm {...shared} />
          <Orders {...shared} />
        </div>
      ) : (
        <div className="columns">
          <OrderBook quote={quote} />
          <TradeForm asset={asset} quote={quote} {...shared} />
          <Offers code={asset.code} {...shared} />
        </div>
      )}
    </main>
  )
}
