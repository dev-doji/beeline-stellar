import { Icon } from './ui.jsx'

const GROUPS = [
  ['Trade', [['dashboard', '#/', 'Trade'], ['markets', '#/markets', 'Stocks'], ['bills', '#/bills', 'Bills'], ['listings', '#/listings', 'Market']]],
  ['Money', [['borrow', '#/borrow', 'Borrow'], ['earn', '#/earn', 'Earn']]],
  ['Yours', [['portfolio', '#/portfolio', 'Portfolio']]]
]

/** Where to go, and nothing else. On a phone it is the menu along the bottom. */
export function Sidebar({ route }) {
  const view = ['markets', 'bills', 'listings', 'borrow', 'earn', 'portfolio'].includes(route.page) ? route.page : 'dashboard'
  return (
    <aside className="side">
      <a className="brand" href="/"><span><img src="/mint-mark.svg" alt="" /></span>Beeline</a>
      <nav aria-label="Main">
        {GROUPS.map(([title, items]) => (
          <div key={title} className="group">
            <p>{title}</p>
            {items.map(([key, href, label]) => (
              <a key={key} href={href} aria-current={view === key ? 'page' : undefined}><Icon name={key} /><span>{label}</span></a>
            ))}
          </div>
        ))}
      </nav>
      <div className="side-foot">
        <a href="/#how"><Icon name="info" /><span>How it works</span></a>
        <a href="https://github.com/dev-doji/beeline-stellar" target="_blank" rel="noreferrer"><Icon name="code" /><span>For developers</span></a>
      </div>
    </aside>
  )
}
