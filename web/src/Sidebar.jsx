import { market } from './useMarket.js'
import { Icon } from './ui.jsx'

export function Sidebar({ route }) {
  const fund = market.assets[0].code
  const view = route.page === 'markets' || route.page === 'portfolio' ? route.page : route.tab === 'exit' ? 'exit' : 'dashboard'
  const item = (key, href, label) => (
    <a href={href} aria-current={view === key ? 'page' : undefined}><Icon name={key} />{label}</a>
  )
  return (
    <aside className="side">
      <a className="brand" href="/"><span><img src="/mint-mark.svg" alt="" /></span>Beeline</a>
      <nav aria-label="Main">
        {item('dashboard', '#/', 'Buy and sell')}
        {item('markets', '#/markets', 'Stock funds')}
        {item('exit', `#/asset/${fund}/exit`, 'Exit rounds')}
        {item('portfolio', '#/portfolio', 'Portfolio')}
      </nav>
      <div className="promo">
        <img src="/art-green/blocks.svg" alt="" width="150" height="150" />
        <strong>Everyone selling?</strong>
        <p>Sell together in a round and all get the same price.</p>
        <a className="button primary" href={`#/asset/${fund}/exit`}>Join a round</a>
      </div>
      <nav className="more" aria-label="More">
        <a href="/#how"><Icon name="book" />How it works</a>
        <a href="https://github.com/dev-doji/beeline-stellar" target="_blank" rel="noreferrer"><Icon name="code" />For developers</a>
      </nav>
    </aside>
  )
}
