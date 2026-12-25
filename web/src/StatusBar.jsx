import { money } from './Markets.jsx'
import { market } from './useMarket.js'

/** The bottom line: whether testnet is answering, the test values, and what they are not. */
export function StatusBar({ state, offline }) {
  return (
    <footer className="foot-bar">
      <span className={offline ? 'down' : 'up'}>● {offline ? 'Testnet not answering' : state ? 'Testnet connected' : 'Connecting…'}</span>
      <ul aria-label="Test values">
        {market.assets.map((a) => <li key={a.code}><a href={`#/asset/${a.code}`}>{a.code} <b>{money(state?.quotes[a.code]?.value, a.code === 'BIX' ? 2 : 4)}</b></a></li>)}
      </ul>
      <span>Testnet. Test assets, nothing here is worth money.</span>
    </footer>
  )
}
