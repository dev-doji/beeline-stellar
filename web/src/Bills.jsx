import { useCallback, useEffect, useState } from 'react'
import { BILLS, billLink, readBill } from './bills.js'
import { balances, mainWallet } from './mainnet.js'
import { NigeriaBill } from './NigeriaBill.jsx'
import { PriceChart, dollars, signed } from './parts.jsx'
import { RealBills } from './RealBills.jsx'
import { StartBox } from './StartBox.jsx'
import { Coin } from './ui.jsx'
import { market } from './useMarket.js'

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

const tradable = (bill) => (bill ? (bill.buyers > 0 ? 'Available' : 'Not available') : 'Loading')

/** The list of bills, or with `code` one bill's own page. */
export function Bills({ code, ...shared }) {
  const { found, failed } = useBills()
  const chosen = BILLS.find((b) => b.code === code)
  if (chosen) return <Bill key={code} bill={chosen} live={found[code]} failed={failed} />

  return (
    <div className="view narrow">
      <header>
        <h1>Treasury bills</h1>
        <p className="lead">Lend to a government by buying its bill. Tap one to buy, sell or transfer it.</p>
      </header>
      {failed && <p className="problem" role="alert">Can't reach Stellar's main network right now. Trying again in a minute.</p>}
      <section className="panel" aria-labelledby="list-title">
        <div className="head"><h2 id="list-title">Government bills</h2><span className="tag money">Real money</span></div>
        <ul className="rows-list">
          {BILLS.map(({ code: c, title }) => {
            const bill = found[c]
            return (
              <li key={c}>
                <a href={`#/bills/${c}`}>
                  <Coin code={c} />
                  <span><strong>{title}</strong><small>{c}</small></span>
                  <span className="end">
                    <strong>{bill?.price ? dollars(bill.price, 4) : '—'}</strong>
                    <small>{bill?.change != null && <><span className={bill.change >= 0 ? 'up' : 'down'}>{signed(bill.change)} in 6 months</span> · </>}{tradable(bill)}</small>
                  </span>
                  <span className="go" aria-hidden="true">›</span>
                </a>
              </li>
            )
          })}
        </ul>
        <p className="note">
          {!market.bills?.length && 'Nigerian Treasury bills are coming soon: we found no real one on Stellar yet. '}
          Beeline has no tie to Etherfuse, which issues these, can take them back and sets who may buy.
        </p>
      </section>
      {market.bills?.length > 0 && <StartBox {...shared} />}
      {(market.bills ?? []).map((b) => <NigeriaBill key={b.code} bill={b} {...shared} />)}
    </div>
  )
}

function Bill({ bill: { code, title, about }, live, failed }) {
  const [held, setHeld] = useState(null)
  const [address, setAddress] = useState('')
  const [problem, setProblem] = useState('')
  const load = useCallback((who) => balances({ address: who }).then(setHeld, (error) => setProblem(error.message)), [])
  // Asks the wallet only when the person wants to see what they hold.
  const showBalance = async () => {
    setProblem('')
    try {
      const wallet = await mainWallet()
      setAddress(wallet.address)
      await load(wallet.address)
    } catch (error) {
      setProblem(error.message)
    }
  }
  const worth = held && live?.price ? Number(held[code]) * live.price : null

  return (
    <div className="asset">
      <a className="back" href="#/bills">‹ All bills</a>
      {failed && <p className="problem" role="alert">Can't reach Stellar's main network right now. Trying again in a minute.</p>}
      <div className="asset-grid">
        <div className="asset-main">
          <section className="balance" aria-label="What you have">
            <div>
              <p className="ask">{title} balance</p>
              <p className="huge">{worth === null ? '—' : dollars(worth)}</p>
              <p className="note">{held ? `${held[code]} ${code}` : <button type="button" className="link" onClick={showBalance}>Connect your wallet to see it</button>}</p>
              {problem && <p className="problem" role="alert">{problem}</p>}
            </div>
            <Coin code={code} />
          </section>
          <section className="price-part" aria-label="Price">
            <p className="ask">{code} price</p>
            <p className="price-now">
              <strong>{live?.price ? dollars(live.price, 4) : '—'}</strong>{' '}
              {live?.change != null && <span className={live.change >= 0 ? 'up' : 'down'}>{signed(live.change)} in 6 months, in dollars</span>}
            </p>
            <p className="note">Read from Stellar's main network · {tradable(live)} at any hour</p>
            <PriceChart points={live?.history} name={code} caption="Each week's average price on Stellar's exchange. Past prices do not tell you future ones." />
          </section>
          <section className="panel" aria-labelledby="about-title">
            <h2 id="about-title">About {title}</h2>
            <p>{about}</p>
            <p>The price rises as interest builds up. You get your money back by selling.</p>
            <p className="note">An investment can lose value, also because exchange rates move.</p>
          </section>
          <section className="panel" aria-labelledby="info-title">
            <h2 id="info-title">Asset info</h2>
            <dl className="rows">
              <div><dt>Issued by</dt><dd>Etherfuse</dd></div>
              <div><dt>Offered by buyers right now</dt><dd>{live ? dollars(live.buyers, 0) : '—'}</dd></div>
              <div><dt>Accounts holding it</dt><dd>{live?.holders?.toLocaleString('en') ?? '—'}</dd></div>
              <div><dt>Public record</dt><dd><a href={billLink(code)} target="_blank" rel="noreferrer">View token</a></dd></div>
            </dl>
            <details className="fold">
              <summary>What you need to buy</summary>
              <p>The <a href="https://www.freighter.app" target="_blank" rel="noreferrer">Varial</a> wallet (formerly Freighter) set to Main Net, a few XLM for Stellar's fees and reserve, and USDC.</p>
            </details>
            <details className="fold">
              <summary>Risks</summary>
              <p>The issuer can take the token back and sets who may hold it. Buyers can be few at times. Beeline has not been audited.</p>
            </details>
          </section>
        </div>
        <div className="asset-side">
          <RealBills code={code} held={held} refresh={() => address && load(address)} showBalance={showBalance} />
        </div>
      </div>
    </div>
  )
}
