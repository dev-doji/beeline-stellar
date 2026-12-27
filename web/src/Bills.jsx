import { useEffect, useState } from 'react'
import { BILLS, billLink, readBill } from './bills.js'
import { NigeriaBill } from './NigeriaBill.jsx'
import { RealBills } from './RealBills.jsx'
import { StartBox } from './StartBox.jsx'
import { market } from './useMarket.js'

const dollars = (n, places = 2) => `$${n.toLocaleString('en', { minimumFractionDigits: places, maximumFractionDigits: places })}`
const percent = (n) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}%`
const day = (time) => new Date(time).toLocaleDateString('en', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** Both bills, read from Stellar's main network once a minute. */
function useBills() {
  const [found, setFound] = useState({})
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let stopped = false
    const load = () => Promise.all(BILLS.map(({ code }) => readBill(code)))
      .then((all) => {
        if (stopped) return
        setFound(Object.fromEntries(BILLS.map(({ code }, i) => [code, all[i]])))
        setFailed(false)
      })
      .catch(() => !stopped && setFailed(true))
    load()
    const timer = setInterval(() => !document.hidden && load(), 60_000)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [])
  return { found, failed }
}

/** Each week's average price on Stellar's exchange. A single closing trade can be far off when trading is thin. */
function Chart({ code, history }) {
  if (!history || history.length < 2) return <div className="chart-space" />
  const closes = history.map((p) => p.price)
  const low = Math.min(...closes)
  const high = Math.max(...closes)
  const x = (i) => (i / (history.length - 1)) * 600
  const y = (price) => 170 - ((price - low) / (high - low || 1)) * 150
  const line = history.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.price).toFixed(1)}`).join('')
  const [first, last] = [history[0], history.at(-1)]
  return (
    <figure className="chart">
      <svg viewBox="0 0 600 180" preserveAspectRatio="none" role="img"
        aria-label={`${code}: ${dollars(first.price, 4)} on ${day(first.time)}, ${dollars(last.price, 4)} on ${day(last.time)}.`}>
        <path className="area" d={`${line}L600 180L0 180Z`} />
        <path className="line" d={line} />
      </svg>
      <div className="head note"><span>{day(first.time)}</span><span>Weekly average price</span><span>{day(last.time)}</span></div>
    </figure>
  )
}

export function Bills(shared) {
  const { found, failed } = useBills()
  const [code, setCode] = useState('USTRY')
  const chosen = BILLS.find((b) => b.code === code)
  const bill = found[code]

  return (
    <div className="view">
      <header>
        <h1>Treasury bills</h1>
        <p className="lead">Lend to a government by buying its bill. The price rises as interest builds up, and you sell when you want your money back.</p>
      </header>
      {failed && <p className="problem" role="alert">Can't reach Stellar's main network right now. Trying again in a minute.</p>}

      <div className="bill-pick" role="radiogroup" aria-label="Which bill">
        {BILLS.map(({ code: c, title }) => (
          <button key={c} type="button" role="radio" aria-checked={c === code} onClick={() => setCode(c)}>
            <span className={`coin ${c.toLowerCase()}`} aria-hidden="true">{c === 'USTRY' ? 'US' : 'MX'}</span>
            <span><strong>{title}</strong><small>{c}</small></span>
            <span className="end">
              <strong>{found[c]?.price ? dollars(found[c].price, 4) : '—'}</strong>
              <small className={found[c]?.change >= 0 ? 'up' : 'down'}>{found[c]?.change == null ? ' ' : `${percent(found[c].change)} in 6 months`}</small>
            </span>
          </button>
        ))}
      </div>

      <div className="bill-desk">
        <RealBills code={code} />
        <section className="panel about" aria-label={`About ${chosen.title}`}>
          <h2>{chosen.title}</h2>
          <p className="note">{chosen.about}</p>
          <Chart code={code} history={bill?.history} />
          <dl className="rows">
            <div><dt>Price for one</dt><dd>{bill?.price ? dollars(bill.price, 4) : '—'}</dd></div>
            <div><dt>Change in six months, in dollars</dt><dd>{bill?.change == null ? '—' : percent(bill.change)}</dd></div>
            <div><dt>Offered by buyers right now</dt><dd>{bill ? dollars(bill.buyers, 0) : '—'}</dd></div>
            <div><dt>Accounts holding it</dt><dd>{bill?.holders?.toLocaleString('en') ?? '—'}</dd></div>
            <div><dt>Issued by</dt><dd><a href={billLink(code)} target="_blank" rel="noreferrer">Etherfuse · public record</a></dd></div>
          </dl>
          <p className="note">Past prices do not tell you future ones. A price can fall.</p>
        </section>
      </div>

      <section className="panel" aria-labelledby="steps-title">
        <h2 id="steps-title">First time? Three things you need</h2>
        <ol className="steps">
          <li><strong>A wallet</strong><span>Install <a href="https://www.freighter.app" target="_blank" rel="noreferrer">Varial</a> (formerly Freighter) and choose Main Net.</span></li>
          <li><strong>XLM and USDC</strong><span>A few XLM for Stellar's fees and reserve, and the USDC you want to spend.</span></li>
          <li><strong>Your approval</strong><span>Enter an amount above, see the price, and approve it in your wallet.</span></li>
        </ol>
      </section>

      {market.bills?.length > 0 && <StartBox {...shared} />}
      {(market.bills ?? []).map((b) => <NigeriaBill key={b.code} bill={b} {...shared} />)}
      <p className="note">
        {!market.bills?.length && 'Nigerian Treasury bills are coming soon: we found no real one on Stellar yet. '}
        Borrowing against bills is not built yet. Beeline has no tie to Etherfuse, which can take its tokens back and sets who may buy.
      </p>
    </div>
  )
}
