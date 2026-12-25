import { UNIT, format } from '../../shared/testnet.js'
import { money } from './Markets.jsx'
import { History } from './History.jsx'
import { Orders } from './Orders.jsx'
import { Offers } from './Trade.jsx'
import { market } from './useMarket.js'

export function Portfolio(shared) {
  const { state, account, wallet } = shared
  const worth = (code) => {
    const value = state?.quotes[code]?.value
    const units = account?.assets[code]?.units
    return value !== undefined && units !== undefined ? (units * value) / UNIT : null
  }
  const priced = state && market.assets.every((a) => !account?.assets[a.code].units || state.quotes[a.code]?.value !== undefined)
  const total = account && priced && market.assets.reduce((sum, a) => sum + (worth(a.code) ?? 0n), account.usdc)
  return (
    <div className="view">
      <header>
        <h1>Portfolio</h1>
        <p className="lead">
          {!wallet ? 'Connect your wallet to see your holdings.'
            : total === null || total === undefined ? 'Loading…'
              : `About ${money(total)} in test money, at published values.`}
        </p>
      </header>
      {wallet && (
        <>
          <section className="panel holdings">
            <h2>Holdings</h2>
            <table>
              <thead><tr><th scope="col">Asset</th><th scope="col">Units</th><th scope="col">Value</th></tr></thead>
              <tbody>
                <tr><td>USDC</td><td>{account ? format(account.usdc) : '…'}</td><td>{money(account?.usdc)}</td></tr>
                {market.assets.map((asset) => (
                  <tr key={asset.code}>
                    <td><a href={`#/asset/${asset.code}`}>{asset.code}</a></td>
                    <td>{account ? format(account.assets[asset.code].units) : '…'}</td>
                    <td>{money(worth(asset.code))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="note">Units locked in an offer or a round are not counted until they come back.</p>
          </section>
          <div className="panel"><Offers {...shared} /></div>
          {state?.round && <Orders {...shared} />}
          <History wallet={wallet} account={account} />
        </>
      )}
    </div>
  )
}
