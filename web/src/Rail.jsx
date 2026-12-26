import { CURRENCIES, setCurrency, useCurrency, useLocal } from './currency.js'
import { useTheme } from './theme.js'
import { format } from '../../shared/testnet.js'
import { titleOf } from './assets.js'
import { money } from './Markets.jsx'
import { worthOf } from './money.js'
import { market } from './useMarket.js'
import { Coin, Icon } from './ui.jsx'
import { forgetWallet, hasAccount } from './wallet.js'

const short = (address) => `${address.slice(0, 5)}…${address.slice(-4)}`

/** The right-hand column: the user's money and what it is in. */
export function Rail({ wallet, setWallet, start, connect, getMoney, state, account, selected, busy }) {
  const [theme, toggleTheme] = useTheme()
  const currency = useCurrency()
  const local = useLocal()
  const { worth, inRounds, total } = worthOf(state, account)
  const signOut = () => {
    forgetWallet()
    setWallet(null)
  }

  return (
    <>
      <section className="account" aria-label="Your money">
        <div className="who">
          <button type="button" className="theme" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          {wallet ? (
            <>
              <span className="chip" title={wallet.address}>{wallet.local ? 'Your account' : short(wallet.address)}</span>
              <button className="quiet" disabled={busy} onClick={signOut}>Sign out</button>
            </>
          ) : (
            <button className="primary" disabled={busy} onClick={start}>{hasAccount() ? 'Continue' : 'Start free'}</button>
          )}
        </div>
        <p className="label">Your money</p>
        <p className="total">{money(total)}</p>
        {local(total) && <p className="local">{local(total)}</p>}
        <label className="currency">
          Also show in
          <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {Object.entries(CURRENCIES).map(([code, [name]]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
        {local(total) && <p className="note credit">An estimate. <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">Rates by Exchange Rate API</a></p>}
        {wallet ? (
          <button disabled={busy} onClick={getMoney}>Add test money</button>
        ) : (
          <p className="note">
            Already have a Stellar wallet? <button type="button" className="link" disabled={busy} onClick={connect}>Connect it</button>
          </p>
        )}
      </section>

      <section className="tokens" aria-labelledby="tokens-title">
        <div className="head"><h2 id="tokens-title">What you have</h2></div>
        <ul>
          <li>
            <div className="token">
              <Coin code="USDC" />
              <span><strong>Cash</strong><small>Digital dollars (USDC)</small></span>
              <span className="end"><strong>{money(account?.usdc)}</strong></span>
            </div>
          </li>
          {market.assets.map((asset) => (
            <li key={asset.code}>
              <a className="token" href={`#/asset/${asset.code}`} aria-current={selected === asset.code ? 'true' : undefined}>
                <Coin code={asset.code} />
                <span><strong>{titleOf(asset.code)}</strong><small>{money(state?.quotes[asset.code]?.value, 2)} each</small></span>
                <span className="end">
                  <strong>{money(worth(asset.code))}</strong>
                  <small>{account ? `${format(account.assets[asset.code].units)} units` : ' '}</small>
                </span>
              </a>
            </li>
          ))}
          {inRounds > 0n && (
            <li>
              <a className="token" href={`#/asset/${market.assets[0].code}`}>
                <span className="coin"><Icon name="exit" /></span>
                <span><strong>Being sold</strong><small>Until the sale finishes</small></span>
                <span className="end"><strong>{money(inRounds)}</strong></span>
              </a>
            </li>
          )}
        </ul>
      </section>
    </>
  )
}
