import { useState } from 'react'
import { format } from '../../shared/testnet.js'
import { REAL } from './assets.js'
import { useLocal } from './currency.js'
import { yearChange } from './fund-history.js'
import { usMarketOpen } from './market-hours.js'
import { worthOf } from './money.js'
import { signed } from './parts.jsx'
import { RealFunds } from './RealFunds.jsx'
import { StartBox } from './StartBox.jsx'
import { Coin } from './ui.jsx'
import { market } from './useMarket.js'

export const money = (units, decimals = 2) => (units === undefined || units === null ? '—' : `$${format(units, decimals)}`)

/** Every stock fund in one list. Tapping one opens its page. */
export function Markets(shared) {
  const { state, account } = shared
  const { worth } = worthOf(state, account)
  const local = useLocal()
  const [only, setOnly] = useState('all')
  const [search, setSearch] = useState('')
  const open = usMarketOpen()
  // Available means someone is offering it on the test exchange right now.
  const available = (code) => Boolean(state?.quotes[code]?.book?.asks?.length)
  const words = search.trim().toLowerCase()
  const shown = market.assets.filter(({ code }) => (only === 'all' || available(code))
    && `${REAL[code].title} ${code} ${REAL[code].about}`.toLowerCase().includes(words))

  return (
    <div className="view narrow">
      <header>
        <h1>Stocks</h1>
        <p className="lead">Stock funds you can buy from $1. Tap one to buy, sell, transfer or borrow against it.</p>
        <p className="more-links"><a href="#/listings">Market</a><a href="#/bills">Treasury bills</a></p>
      </header>
      <StartBox {...shared} />
      <div className="filters">
        <div className="chips" role="group" aria-label="Show">
          <button type="button" aria-pressed={only === 'all'} onClick={() => setOnly('all')}>All stocks</button>
          <button type="button" aria-pressed={only === 'available'} onClick={() => setOnly('available')}>Available to trade</button>
        </div>
        <input type="search" aria-label="Search stocks" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <section className="panel" aria-labelledby="list-title">
        <div className="head"><h2 id="list-title">US stock funds</h2><span className="note">{open ? 'US market open' : 'US market closed'}</span></div>
        {shown.length === 0 && <p className="note">{words ? 'No fund matches that.' : 'Nothing is on offer at this moment.'}</p>}
        <ul className="rows-list">
          {shown.map(({ code }) => {
            const price = state?.quotes[code]?.value
            const change = yearChange(code)
            const units = account?.assets[code]?.units
            return (
              <li key={code}>
                <a href={`#/asset/${code}`}>
                  <Coin code={code} />
                  <span><strong>{REAL[code].title}</strong><small>{units ? `You have ${money(worth(code))}` : code}</small></span>
                  <span className="end">
                    <strong>{money(price)}</strong>
                    <small><span className={change >= 0 ? 'up' : 'down'}>{signed(change)} a year</span> · {!state ? 'Loading' : available(code) ? 'Available' : 'Not available'}</small>
                    {local(price) && <small>{local(price)}</small>}
                  </span>
                  <span className="go" aria-hidden="true">›</span>
                </a>
              </li>
            )
          })}
        </ul>
        <p className="note">Test copies on Stellar's test network. They can be traded at any hour, whether the US market is open or not.</p>
      </section>
      <RealFunds />
    </div>
  )
}
