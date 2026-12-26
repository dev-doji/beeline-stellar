import { CURRENCIES, setCurrency, useCurrency } from './currency.js'
import { useTheme } from './theme.js'
import { Icon } from './ui.jsx'
import { forgetWallet, hasAccount } from './wallet.js'

const short = (address) => `${address.slice(0, 5)}…${address.slice(-4)}`

/** The bar across the top: where to go, which money to show, and who is signed in. */
export function TopBar({ route, wallet, setWallet, start, busy }) {
  const [theme, toggleTheme] = useTheme()
  const currency = useCurrency()
  const view = route.page === 'markets' || route.page === 'portfolio' ? route.page : 'dashboard'
  const item = (key, href, label) => (
    <a href={href} aria-current={view === key ? 'page' : undefined}><Icon name={key} /><span>{label}</span></a>
  )
  const signOut = () => {
    forgetWallet()
    setWallet(null)
  }
  return (
    <header className="topbar">
      <div className="inner">
        <a className="brand" href="/"><span><img src="/mint-mark.svg" alt="" /></span>Beeline</a>
        <nav aria-label="Main">
          {item('dashboard', '#/', 'Trade')}
          {item('markets', '#/markets', 'Stock funds')}
          {item('portfolio', '#/portfolio', 'Portfolio')}
        </nav>
        <div className="who">
          <select aria-label="Also show amounts in" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {Object.entries(CURRENCIES).map(([code, [name]]) => <option key={code} value={code}>{name}</option>)}
          </select>
          <button type="button" className="theme" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          {wallet ? (
            <>
              <span className="chip" title={wallet.address}>{wallet.local ? 'Your account' : short(wallet.address)}</span>
              <button type="button" className="quiet" disabled={busy} onClick={signOut}>Sign out</button>
            </>
          ) : (
            <button type="button" className="start-now" disabled={busy} onClick={start}>{hasAccount() ? 'Continue' : 'Start free'}</button>
          )}
        </div>
      </div>
    </header>
  )
}
