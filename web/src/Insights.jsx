import { useEffect, useRef, useState } from 'react'
import { HOLDINGS, TICKERS } from './assets.js'
import ngBills from './ng-bills.json'
import { IndexFund } from './IndexFund.jsx'
import { useTheme } from './theme.js'
import { market } from './useMarket.js'
import { Coin } from './ui.jsx'

/** One of TradingView's free embedded widgets: real market data, drawn and credited by them. */
function Widget({ kind, config, height, symbol, label }) {
  const box = useRef(null)
  const settings = JSON.stringify({ ...config, height })
  useEffect(() => {
    const host = box.current
    const script = document.createElement('script')
    script.src = `https://s3.tradingview.com/external-embedding/embed-widget-${kind}.js`
    script.async = true
    script.textContent = settings
    const target = document.createElement('div')
    target.className = 'tradingview-widget-container__widget'
    // Wait a tick: a script removed while it loads throws inside TradingView's code.
    const timer = setTimeout(() => host.replaceChildren(target, script))
    return () => {
      clearTimeout(timer)
      host.replaceChildren()
    }
  }, [kind, settings])
  return (
    <figure className="chart">
      <div className="tradingview-widget-container" ref={box} style={{ height }} />
      <figcaption className="note">
        <a href={`https://www.tradingview.com/symbols/${symbol.replace(':', '-')}/`} target="_blank" rel="noreferrer">{label} on TradingView</a>
      </figcaption>
    </figure>
  )
}

function Stock({ code }) {
  const symbol = TICKERS[code]
  const ticker = symbol.split(':')[1]
  const [tab, setTab] = useState('price')
  const [theme] = useTheme()
  const common = { colorTheme: theme, isTransparent: true, locale: 'en', width: '100%' }
  return (
    <>
      <div className="ranges" role="group" aria-label="Show">
        <button type="button" aria-pressed={tab === 'price'} onClick={() => setTab('price')}>Price</button>
        <button type="button" aria-pressed={tab === 'figures'} onClick={() => setTab('figures')}>Company figures</button>
      </div>
      {tab === 'price' ? (
      <Widget kind="symbol-overview" height={380} symbol={symbol} label={`${ticker} price`} config={{
        ...common, symbols: [[ticker, `${symbol}|12M`]], chartType: 'area', lineColor: '#00e364', topColor: 'rgba(0, 227, 100, 0.28)',
        bottomColor: 'rgba(0, 227, 100, 0)', lineWidth: 2, dateRanges: ['1d|5', '1m|30', '3m|60', '12m|1D', '60m|1W', 'all|1M']
      }} />
      ) : (
        <Widget kind="financials" height={420} symbol={symbol} label={`${ticker} financials`} config={{ ...common, symbol, displayMode: 'regular' }} />
      )}
      <p className="note">
        Real market history of {ticker}. {code} is a test token: it is not a share, and its test price is copied from a recent close and does not update by itself.
      </p>
    </>
  )
}

const TREASURY = 'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/avg_interest_rates'
const month = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en', { month: 'short', year: 'numeric', timeZone: 'UTC' })
const RANGES = [['1Y', 12], ['5Y', 60], ['10Y', 120]]

/** The average interest rate the US government pays on one kind of Treasury security, month by month. */
function UsRates({ security }) {
  const [points, setPoints] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let stopped = false
    const query = new URLSearchParams({
      filter: `security_desc:eq:${security}`, sort: '-record_date', 'page[size]': '120', fields: 'record_date,avg_interest_rate_amt'
    })
    setPoints(null)
    setFailed(false)
    fetch(`${TREASURY}?${query}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(response.statusText))))
      .then(({ data }) => !stopped && setPoints(data.map((d) => ({ date: d.record_date, rate: Number(d.avg_interest_rate_amt) })).reverse()))
      .catch(() => !stopped && setFailed(true))
    return () => { stopped = true }
  }, [security])

  if (failed) return <p className="note">The Treasury's data could not be loaded. Try again later.</p>
  if (!points?.length) return <p className="note">Loading the Treasury's figures…</p>
  return (
    <RateChart points={points} what={security} kind="average rate">
      Real figures from <a href="https://fiscaldata.treasury.gov/datasets/average-interest-rates-treasury-securities/" target="_blank" rel="noreferrer">US Treasury Fiscal Data</a>.
    </RateChart>
  )
}

/** Auction results saved from the Central Bank of Nigeria by scripts/ngbills.mjs. */
const NigerianRates = ({ tenor }) => (
  <RateChart points={ngBills[tenor]} what={`${tenor}-day Nigerian Treasury bills`} kind="auction rate">
    Real auction results from the <a href="https://www.cbn.gov.ng/rates/govtsecurities.html" target="_blank" rel="noreferrer">Central Bank of Nigeria</a>, one
    a month, saved up to the date shown. These rates are in naira; the test token trades in test dollars and does not earn them.
  </RateChart>
)

function RateChart({ points, what, kind, children }) {
  const [months, setMonths] = useState(60)
  const shown = points.slice(-months)
  const rates = shown.map((p) => p.rate)
  const low = Math.min(...rates)
  const high = Math.max(...rates)
  const x = (i) => (i / (shown.length - 1)) * 600
  const y = (rate) => 170 - ((rate - low) / (high - low || 1)) * 150
  const line = shown.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.rate).toFixed(1)}`).join('')
  const last = shown.at(-1)
  const first = shown[0]

  return (
    <figure className="chart">
      <div className="head">
        <p><span className="big">{last.rate.toFixed(2)}%</span> <span className="note">{kind}, {month(last.date)}</span></p>
        <div className="ranges" role="group" aria-label="Period">
          {RANGES.map(([label, n]) => <button key={label} type="button" aria-pressed={months === n} onClick={() => setMonths(n)}>{label}</button>)}
        </div>
      </div>
      <svg viewBox="0 0 600 180" preserveAspectRatio="none" role="img"
        aria-label={`${kind} on ${what}: ${first.rate.toFixed(2)}% in ${month(first.date)}, ${last.rate.toFixed(2)}% in ${month(last.date)}.`}>
        <path className="area" d={`${line}L600 180L0 180Z`} />
        <path className="line" d={line} />
      </svg>
      <div className="head note"><span>{month(first.date)}</span><span>{month(last.date)}</span></div>
      <dl className="facts">
        <div><dt>Lowest</dt><dd>{low.toFixed(2)}%</dd></div>
        <div><dt>Highest</dt><dd>{high.toFixed(2)}%</dd></div>
        <div><dt>Change</dt><dd>{(last.rate - first.rate >= 0 ? '+' : '') + (last.rate - first.rate).toFixed(2)} points</dd></div>
      </dl>
      <figcaption className="note">{children}</figcaption>
    </figure>
  )
}

/** A fund's mix. Stocks open their own page; Treasury classes open their rate history here. */
function Fund({ code }) {
  const holdings = HOLDINGS[code]
  const stocks = holdings.some((h) => TICKERS[h.key])
  const [open, setOpen] = useState(holdings[0].key)
  const row = (h) => (
    <>
      <Coin code={h.key} />
      <span className="who"><strong>{h.key}</strong><small className="note">{h.name}</small></span>
      <span className="weight"><strong>{h.weight}%</strong><span className="meter"><i style={{ width: `${h.weight}%` }} /></span></span>
    </>
  )
  return (
    <>
      <p className="note">An example mix for this test fund. The fund token holds nothing and is not backed by these.</p>
      <ul className="mix">
        {holdings.map((h) => (
          <li key={h.key}>
            {stocks
              ? <a href={`#/asset/${h.key}`}>{row(h)}</a>
              : <button type="button" aria-pressed={open === h.key} onClick={() => setOpen(h.key)}>{row(h)}</button>}
          </li>
        ))}
      </ul>
      {!stocks && (holdings[0].tenor
        ? <NigerianRates key={open} tenor={holdings.find((h) => h.key === open).tenor} />
        : <UsRates security={open} />)}
    </>
  )
}

export function Insights({ code, shared }) {
  const index = market.assets.find((a) => a.code === code)?.kind === 'index'
  return (
    <section className="insights" aria-label={index || HOLDINGS[code] ? 'What is inside' : 'Performance'}>
      {index ? <IndexFund {...shared} /> : HOLDINGS[code] ? <Fund code={code} /> : <Stock code={code} />}
    </section>
  )
}
