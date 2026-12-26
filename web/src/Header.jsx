import { CURRENCIES, setCurrency, useCurrency } from './currency.js'
import { useTheme } from './theme.js'
import { Icon } from './ui.jsx'
import { forgetWallet, hasAccount } from './wallet.js'

const short = (address) => `${address.slice(0, 5)}…${address.slice(-4)}`

/** The bar across the top: how amounts are shown, adding money, and who is signed in. */
export function Header({ wallet, setWallet, start, getMoney, busy }) {
  const [theme, toggleTheme] = useTheme()
  const currency = useCurrency()
  const signOut = () => {
    forgetWallet()
    setWallet(null)
  }
  return (
    <header className="header">
      <a className="brand" href="/"><span><img src="/mint-mark.svg" alt="" /></span>Beeline</a>
      <p className="test-tag" title="The money and funds here are not real.">Test version<span>: money and funds are not real</span></p>
      <div className="tools">
        <select aria-label="Also show amounts in" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          {Object.entries(CURRENCIES).map(([code, [name]]) => <option key={code} value={code}>{name}</option>)}
        </select>
        <button type="button" className="theme" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
        {wallet ? (
          <>
            <button type="button" className="primary add-money" disabled={busy} onClick={getMoney}>Add test money</button>
            <details className="account-menu">
              <summary><i aria-hidden="true" />{wallet.local ? 'Account' : short(wallet.address)}</summary>
              <div onClick={(e) => e.currentTarget.parentElement.removeAttribute('open')}>
                <p>{short(wallet.address)}</p>
                <a href="#/portfolio">Account details</a>
                <button type="button" disabled={busy} onClick={signOut}>Sign out</button>
              </div>
            </details>
          </>
        ) : (
          <button type="button" className="primary" disabled={busy} onClick={start}>{hasAccount() ? 'Continue' : 'Start free'}</button>
        )}
      </div>
    </header>
  )
}
