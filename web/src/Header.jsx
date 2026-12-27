import { CURRENCIES, setCurrency, useCurrency } from './currency.js'
import { Dropdown } from './Dropdown.jsx'
import { useTheme } from './theme.js'
import { Icon } from './ui.jsx'
import { forgetWallet, hasAccount } from './wallet.js'

const SIGNS = { USD: '$', NGN: '₦', GHS: '₵', KES: 'KSh', ZAR: 'R', GBP: '£', EUR: '€' }
const OPTIONS = Object.entries(CURRENCIES).map(([value, [label]]) => ({ value, label, mark: SIGNS[value] }))
const short = (address) => `${address.slice(0, 5)}…${address.slice(-4)}`

/** The bar across the top: how amounts are shown, adding money, and who is signed in. */
export function Header({ real, wallet, setWallet, start, connect, getMoney, busy }) {
  const [theme, toggleTheme] = useTheme()
  const currency = useCurrency()
  const signOut = () => {
    forgetWallet()
    setWallet(null)
  }
  return (
    <header className="header">
      <a className="brand" href="/"><span><img src="/mint-mark.svg" alt="" /></span>Beeline</a>
      <p className="test-tag">{real ? 'Real money on this page' : 'Test version'}</p>
      <div className="tools">
        <Dropdown className="currency" label="Also show amounts in" value={currency} options={OPTIONS} onChange={setCurrency} />
        <button type="button" className="theme" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
        {wallet ? (
          <>
            {!real && <button type="button" className="primary add-money" disabled={busy} onClick={getMoney}>Add test money</button>}
            <details className="account-menu"
              onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && e.currentTarget.removeAttribute('open')}
              onKeyDown={(e) => e.key === 'Escape' && (e.currentTarget.removeAttribute('open'), e.currentTarget.firstChild.focus())}>
              <summary onClick={(e) => e.currentTarget.focus()}><i aria-hidden="true" /><span>{wallet.local ? 'Account' : short(wallet.address)}</span><Icon name="chevron" /></summary>
              <div className="menu" tabIndex={-1} onClick={(e) => e.currentTarget.parentElement.removeAttribute('open')}>
                <p>{short(wallet.address)}</p>
                <a href="#/portfolio">Account details</a>
                {wallet.local && !real && <button type="button" disabled={busy} onClick={connect}>Connect my Stellar wallet</button>}
                <button type="button" disabled={busy} onClick={signOut}>Sign out</button>
              </div>
            </details>
          </>
        ) : (
          <>
            {!real && <button type="button" className="link header-connect" disabled={busy} onClick={connect}>Connect wallet</button>}
            <button type="button" className="primary" disabled={busy} onClick={start}>{hasAccount() ? 'Continue' : 'Start free'}</button>
          </>
        )}
      </div>
    </header>
  )
}
