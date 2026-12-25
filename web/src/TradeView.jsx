import { useState } from 'react'
import { contractLink, format } from '../../shared/testnet.js'
import { Cards } from './Cards.jsx'
import { History } from './History.jsx'
import { HOLDINGS } from './assets.js'
import { Insights } from './Insights.jsx'
import { money } from './Markets.jsx'
import { OrderForm } from './OrderForm.jsx'
import { Orders } from './Orders.jsx'
import { QuickTrade } from './QuickTrade.jsx'
import { RoundPanel } from './RoundPanel.jsx'
import { market } from './useMarket.js'
import { Coin, Icon } from './ui.jsx'

/** The dashboard: balances on top, the chosen asset and its history, and the wallet and trading beside them. */
export function TradeView({ asset, tab, ...shared }) {
  const { state, account, wallet, busy, connect, getMoney } = shared
  const [buying, setBuying] = useState(true)
  const quote = state?.quotes[asset.code]
  const isFund = asset.contract === market.fund
  const exit = isFund && tab === 'exit'

  const trade = (code, next) => {
    setBuying(next)
    window.location.hash = `#/asset/${code}`
    // On a narrow screen the form is far below the cards.
    setTimeout(() => document.getElementById('quick-trade')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }

  return (
    <div className="dash">
      <Cards state={state} account={account} wallet={wallet} selected={asset.code} busy={busy} getMoney={getMoney} connect={connect} onTrade={trade} />

      <div className="columns">
        <div className="col">
          <section className="panel" aria-labelledby="asset-title">
            <header className="hero">
              <Coin code={asset.code} />
              <div>
                <h1 id="asset-title">{asset.code}</h1>
                <p className="note">{asset.name}</p>
              </div>
              <div className="end">
                <p className="big">{money(quote?.value, 4)}</p>
                <p className="note">
                  <a href={contractLink(asset.contract)} target="_blank" rel="noreferrer">test value · contract</a>
                </p>
              </div>
            </header>
            {isFund && (
              <div className="switch" role="group" aria-label="View">
                <a href={`#/asset/${asset.code}`} aria-current={!exit ? 'true' : undefined}>{HOLDINGS[asset.code] ? 'What’s inside' : 'Performance'}</a>
                <a href={`#/asset/${asset.code}/exit`} aria-current={exit ? 'true' : undefined}><Icon name="exit" />Exit round</a>
              </div>
            )}
            {!exit && <Insights code={asset.code} shared={shared} />}
            {exit && (
              <>
                <h2 className="label">How to try an exit</h2>
                <ol className="steps">
                  <li>If the round says “Closed”, press “Settle round” to start a new one.</li>
                  <li>Place a sell order below.</li>
                  <li>Press “Add a test buyer”, so there is someone on the other side.</li>
                  <li>When the countdown ends (up to 5 minutes), press “Settle round”.</li>
                  <li>Press “Collect” on your order to receive your USDC.</li>
                </ol>
              </>
            )}
          </section>
          {exit && (
            <>
              {state ? <RoundPanel {...shared} /> : <section className="panel">Loading the round…</section>}
              <OrderForm {...shared} />
              <Orders {...shared} />
            </>
          )}
          <History wallet={wallet} account={account} />
        </div>

        <div className="col">
          <section className="panel" aria-labelledby="wallet-title">
            <h2 id="wallet-title">My wallet</h2>
            <div className="passes">
              <div className="pass lit">
                <span>Stellar testnet</span>
                <strong>{wallet ? `${wallet.address.slice(0, 4)} •••• •••• ${wallet.address.slice(-4)}` : 'Not connected'}</strong>
                <small>Test dollars <b>{account ? format(account.usdc) : '—'} USDC</b></small>
              </div>
              <a className="pass" href={`#/asset/${market.assets.find((a) => a.contract === market.fund).code}/exit`}>
                <span>Exit round</span>
                <strong>Leaving a fund?</strong>
                <small>Every seller gets one price <b>Open</b></small>
              </a>
            </div>
          </section>
          <QuickTrade asset={asset} buying={buying} setBuying={setBuying} {...shared} />
        </div>
      </div>
    </div>
  )
}
