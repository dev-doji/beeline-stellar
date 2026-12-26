import { Icon } from './ui.jsx'

export function Sidebar({ route }) {
  const view = route.page === 'markets' || route.page === 'portfolio' ? route.page : 'dashboard'
  const item = (key, href, label) => (
    <a href={href} aria-current={view === key ? 'page' : undefined}><Icon name={key} />{label}</a>
  )
  return (
    <aside className="side">
      <a className="brand" href="/"><span><img src="/mint-mark.svg" alt="" /></span>Beeline</a>
      <nav aria-label="Main">
        {item('dashboard', '#/', 'Buy and sell')}
        {item('markets', '#/markets', 'Stock funds')}
        {item('portfolio', '#/portfolio', 'Portfolio')}
      </nav>
      <nav className="more" aria-label="More">
        <a href="/#how"><Icon name="book" />How it works</a>
        <a href="https://github.com/dev-doji/beeline-stellar" target="_blank" rel="noreferrer"><Icon name="code" />For developers</a>
      </nav>
    </aside>
  )
}
