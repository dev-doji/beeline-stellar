import { contractLink } from '../../shared/testnet.js'
import { market } from './useMarket.js'
import { forgetWallet } from './wallet.js'

const short = (address) => `${address.slice(0, 5)}…${address.slice(-4)}`

export function TopNav({ route, wallet, setWallet, connect, busy }) {
  const fund = market.fund && market.assets.find((a) => a.contract === market.fund).code
  const view = route.page === 'markets' || route.page === 'portfolio' ? route.page : route.tab === 'exit' ? 'exit' : 'dashboard'
  const item = (key, href, label) => <a href={href} aria-current={view === key ? 'page' : undefined}>{label}</a>
  const disconnect = () => {
    forgetWallet()
    setWallet(null)
  }
  return (
    <header className="top">
      <a className="brand" href="/"><span><img src="/mint-mark.svg" alt="" /></span>Beeline</a>
      <nav aria-label="Main">
        {item('dashboard', '#/', 'Trade')}
        {item('portfolio', '#/portfolio', 'Portfolio')}
        {item('markets', '#/markets', 'Markets')}
        {item('exit', `#/asset/${fund}/exit`, 'Exit rounds')}
        <details onClick={(e) => e.target.tagName === 'A' && e.currentTarget.removeAttribute('open')}>
          <summary>More</summary>
          <div>
            <a href="/#how">How it works</a>
            <a href={contractLink(market.exit)} target="_blank" rel="noreferrer">Exit contract</a>
            {market.index && <a href={contractLink(market.index)} target="_blank" rel="noreferrer">Index contract</a>}
            <a href="https://github.com/dev-doji/beeline-stellar" target="_blank" rel="noreferrer">Source code</a>
          </div>
        </details>
      </nav>
      <div className="session">
        {wallet ? (
          <>
            <span className="chip" title={wallet.address}>{short(wallet.address)}</span>
            <button className="quiet" disabled={busy} onClick={disconnect}>Disconnect</button>
          </>
        ) : (
          <button className="primary" disabled={busy} onClick={connect}>Connect wallet</button>
        )}
      </div>
    </header>
  )
}
