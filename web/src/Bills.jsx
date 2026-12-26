import { useEffect, useState } from 'react'
import { BILLS, billLink, readBill, sellNow } from './bills.js'

const dollars = (n, places = 2) => `$${n.toLocaleString('en', { minimumFractionDigits: places, maximumFractionDigits: places })}`

/** Real government bill tokens, and how much of them could be sold at this moment. */
export function Bills() {
  const [found, setFound] = useState({})
  const [failed, setFailed] = useState(false)
  const [text, setText] = useState('1000')
  const wanted = Number(text.replaceAll(',', ''))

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

  return (
    <div className="view">
      <header>
        <h1>Treasury bills</h1>
        <p className="lead">Real tokens on Stellar's main network, with real prices and real offers. <span className="tag live">Live</span></p>
      </header>
      {failed && <p className="problem" role="alert">Can't reach Stellar's main network right now. Trying again in a minute.</p>}
      <section className="panel form-card">
        <label>If you wanted to sell this much today, in dollars
          <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      </section>
      <div className="pair">
        {BILLS.map(({ code, title, about }) => {
          const bill = found[code]
          const sale = bill?.price && wanted > 0 ? sellNow(bill, wanted) : null
          return (
            <section className="panel bill" key={code} aria-label={title}>
              <h2>{title} <small>{code}</small></h2>
              <p className="note">{about}</p>
              <dl className="facts">
                <div><dt>Price</dt><dd className="big">{bill?.price ? dollars(bill.price, 4) : '—'}</dd></div>
                <div><dt>Six months, in dollars</dt><dd className={`big ${bill?.change >= 0 ? 'up' : 'down'}`}>{bill?.change == null ? '—' : `${bill.change >= 0 ? '+' : '−'}${Math.abs(bill.change).toFixed(1)}%`}</dd></div>
                <div><dt>Buyers waiting with</dt><dd>{bill ? dollars(bill.buyers, 0) : '—'}</dd></div>
                <div><dt>Accounts holding it</dt><dd>{bill?.holders?.toLocaleString('en') ?? '—'}</dd></div>
              </dl>
              {sale && (
                <p className="answer" role="status">
                  {sale.unsold > 0.01
                    ? <>Only {dollars(wanted - sale.unsold)} could be sold now; {dollars(sale.unsold)} would have to wait.</>
                    : <>You would get <strong>{dollars(sale.got)}</strong>, {sale.cost < 0.01 ? 'at almost no cost' : `${sale.cost.toFixed(2)}% under the price`}.</>}
                </p>
              )}
              <p><a href={billLink(code)} target="_blank" rel="noreferrer">See the public record</a></p>
            </section>
          )
        })}
      </div>
      <p className="note">
        Buying and borrowing against these from Beeline is not built yet. Etherfuse issues them, can take them back,
        and sets who may buy. Beeline has no tie to Etherfuse.
      </p>
    </div>
  )
}
