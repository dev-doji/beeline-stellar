import { format } from '../../shared/testnet.js'
import { titleOf } from './assets.js'
import { CashOut } from './CashOut.jsx'
import { useLocal } from './currency.js'
import { money } from './Markets.jsx'
import { worthOf } from './money.js'
import { History } from './History.jsx'
import { StartBox } from './StartBox.jsx'
import { Offers } from './Trade.jsx'
import { market } from './useMarket.js'
import { Coin } from './ui.jsx'

export function Portfolio(shared) {
  const { state, account, wallet } = shared
  const local = useLocal()
  const { worth, inRounds, total } = worthOf(state, account)
  const held = market.assets.filter((a) => account?.assets[a.code].units)
  return (
    <div className="view">
      <header>
        <h1>Portfolio</h1>
        <p className="lead">
          {!wallet ? 'Everything you own will be here.'
            : total === undefined ? 'Loading…'
              : `You have about ${money(total)} in test money${local(total) ? `, ${local(total)}` : ''}.`}
        </p>
      </header>
      <StartBox {...shared} />
      {wallet && (
        <>
          <div className="deal main-first">
            <div className="deal-main">
              <section className="panel" aria-labelledby="own-title">
                <h2 id="own-title">What you own</h2>
                <ul className="items">
                  <li className="row"><span className="cell"><Coin code="USDC" /><span><strong>Cash</strong><small>Test dollars</small></span></span>
                    <span className="end"><strong>{money(account?.usdc)}</strong></span></li>
                  {held.map(({ code }) => (
                    <li key={code}><a href={`#/asset/${code}`}>
                      <span className="cell"><Coin code={code} /><span><strong>{titleOf(code)}</strong><small>{format(account.assets[code].units)} units</small></span></span>
                      <span className="end"><strong>{money(worth(code))}</strong><small>Trade ›</small></span>
                    </a></li>
                  ))}
                  {(market.bills ?? []).filter((b) => account?.bills?.[b.code]?.units).map(({ code }) => (
                    <li key={code}><a href="#/bills">
                      <span className="cell"><Coin code={code} /><span><strong>{titleOf(code)}</strong><small>{format(account.bills[code].units)} units</small></span></span>
                      <span className="end"><strong>{money((account.bills[code].units * (state?.bills?.[code] ?? 0n)) / 10_000_000n)}</strong><small>Open ›</small></span>
                    </a></li>
                  ))}
                  {inRounds > 0n && <li><a href={`#/asset/${market.assets[0].code}`}><span className="cell"><strong>Being sold</strong></span><span className="end"><strong>{money(inRounds)}</strong></span></a></li>}
                </ul>
              </section>
            </div>
            <div className="deal-side">
              {account?.offers.length > 0 && <div className="panel"><Offers {...shared} /></div>}
              <CashOut />
            </div>
          </div>
          <History wallet={wallet} account={account} />
          <details className="more-info">
            <summary>Account details</summary>
            <div className="panel">
              <p className="address">{wallet.address}</p>
              <p className="note">
                This is your account number on the Stellar test network.{' '}
                <a href={`https://stellar.expert/explorer/testnet/account/${wallet.address}`} target="_blank" rel="noreferrer">See its public record</a>
              </p>
              {wallet.local && <p className="note">Your account is kept in this browser. Clearing the browser's data removes it, and there is no way to get it back.</p>}
            </div>
          </details>
        </>
      )}
    </div>
  )
}
