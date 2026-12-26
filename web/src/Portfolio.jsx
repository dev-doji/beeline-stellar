import { format } from '../../shared/testnet.js'
import { titleOf } from './assets.js'
import { money } from './Markets.jsx'
import { worthOf } from './money.js'
import { History } from './History.jsx'
import { Orders } from './Orders.jsx'
import { StartBox } from './StartBox.jsx'
import { Offers } from './Trade.jsx'
import { market } from './useMarket.js'

export function Portfolio(shared) {
  const { state, account, wallet } = shared
  const { worth, inRounds, total } = worthOf(state, account)
  const held = market.assets.filter((a) => account?.assets[a.code].units)
  return (
    <div className="view">
      <header>
        <h1>Portfolio</h1>
        <p className="lead">
          {!wallet ? 'Everything you own will be here.'
            : total === undefined ? 'Loading…'
              : `You have about ${money(total)} in test money.`}
        </p>
      </header>
      <StartBox {...shared} />
      {wallet && (
        <>
          <section className="panel holdings">
            <h2>What you own</h2>
            <table>
              <thead><tr><th scope="col">Name</th><th scope="col">Units</th><th scope="col">Worth</th></tr></thead>
              <tbody>
                <tr><td>Cash</td><td>—</td><td>{money(account?.usdc)}</td></tr>
                {held.map(({ code }) => (
                  <tr key={code}>
                    <td><a href={`#/asset/${code}`}>{titleOf(code)}</a></td>
                    <td>{format(account.assets[code].units)}</td>
                    <td>{money(worth(code))}</td>
                  </tr>
                ))}
                {inRounds > 0n && <tr><td><a href={`#/asset/${market.assets[0].code}/exit`}>In an exit round</a></td><td>—</td><td>{money(inRounds)}</td></tr>}
              </tbody>
            </table>
          </section>
          <div className="panel"><Offers {...shared} /></div>
          {state?.round && <Orders {...shared} />}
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
