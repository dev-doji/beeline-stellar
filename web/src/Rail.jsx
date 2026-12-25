import { useState } from 'react'
import { useTheme } from './theme.js'
import { UNIT, format } from '../../shared/testnet.js'
import { REGIONS, money } from './Markets.jsx'
import { market } from './useMarket.js'
import { Coin, Icon } from './ui.jsx'
import { forgetWallet } from './wallet.js'

const short = (address) => `${address.slice(0, 5)}…${address.slice(-4)}`

/** The right-hand column: the wallet, what it is worth, and everything it can hold. */
export function Rail({ wallet, setWallet, connect, getMoney, state, account, selected, busy }) {
  const [hideEmpty, setHideEmpty] = useState(false)
  const [theme, toggleTheme] = useTheme()
  const worth = (code) => {
    const value = state?.quotes[code]?.value
    const units = account?.assets[code]?.units
    return value !== undefined && units !== undefined ? (units * value) / UNIT : undefined
  }
  // No total until every asset held has a price, or it would read too low.
  const priced = state && market.assets.every((a) => !account?.assets[a.code]?.units || state.quotes[a.code]?.value !== undefined)
  const total = account && priced ? market.assets.reduce((sum, a) => sum + (worth(a.code) ?? 0n), account.usdc) : undefined
  const disconnect = () => {
    forgetWallet()
    setWallet(null)
  }
  const rows = market.assets.filter((a) => !(hideEmpty && account && account.assets[a.code].units === 0n))

  return (
    <>
      <section className="account" aria-label="Wallet">
        <div className="who">
          <button type="button" className="theme" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          {wallet ? (
            <>
              <span className="chip" title={wallet.address}>{short(wallet.address)}</span>
              <button className="quiet" disabled={busy} onClick={disconnect}>Disconnect</button>
            </>
          ) : (
            <button className="primary" disabled={busy} onClick={connect}>Connect wallet</button>
          )}
        </div>
        <p className="label">Total balance</p>
        <p className="total">{money(total)}</p>
        {wallet ? (
          <button disabled={busy} onClick={getMoney}>
            Get test money
          </button>
        ) : (
          <p className="note">
            Use your own testnet wallet: <a href="https://www.freighter.app" target="_blank" rel="noreferrer">get Varial</a> and set it to Testnet.
          </p>
        )}
      </section>

      <section className="tokens" aria-labelledby="tokens-title">
        <div className="head">
          <h2 id="tokens-title">Assets</h2>
          <label className="toggle">
            <input type="checkbox" checked={hideEmpty} onChange={(e) => setHideEmpty(e.target.checked)} /> Hide empty
          </label>
        </div>
        <ul>
          <li>
            <div className="token">
              <Coin code="USDC" />
              <span><strong>USDC</strong><small>Test dollars</small></span>
              <span className="end"><strong>{account ? format(account.usdc) : '—'}</strong><small>{money(account?.usdc)}</small></span>
            </div>
          </li>
        </ul>
        {REGIONS.map(([region, title]) => rows.some((a) => a.region === region) && (
          <div key={region}>
            <h3 className="region">{title}</h3>
            <ul>
          {rows.filter((a) => a.region === region).map((asset) => (
            <li key={asset.code}>
              <a className="token" href={`#/asset/${asset.code}`} aria-current={selected === asset.code ? 'true' : undefined}>
                <Coin code={asset.code} />
                <span><strong>{asset.code}</strong><small>{money(state?.quotes[asset.code]?.value, 4)}</small></span>
                <span className="end">
                  <strong>{account ? format(account.assets[asset.code].units) : '—'}</strong>
                  <small>{money(worth(asset.code))}</small>
                </span>
              </a>
            </li>
          ))}
            </ul>
          </div>
        ))}
      </section>
    </>
  )
}
