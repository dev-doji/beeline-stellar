import { useEffect, useRef, useState } from 'react'
import { toUnits } from '../../shared/testnet.js'
import { useLocal } from './currency.js'
import { WORST, issuerValue, mainWallet, quote, swap } from './mainnet.js'

const show = (n, places) => n.toLocaleString('en', { minimumFractionDigits: places, maximumFractionDigits: places })

/** Buy or sell a real bill with real USDC, from the user's own wallet. The price follows what is typed. */
export function RealBills({ code }) {
  const [side, setSide] = useState('buy')
  const [amount, setAmount] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [order, setOrder] = useState(null)
  const [problem, setProblem] = useState('')
  const [done, setDone] = useState(null)
  const [busy, setBusy] = useState(false)
  const signing = useRef(false)
  const local = useLocal()
  const buying = side === 'buy'
  const typed = amount.trim()
  // A price only counts for exactly what it was asked about.
  const current = order && order.code === code && order.side === side && order.amount === typed ? order : null

  useEffect(() => {
    setProblem('')
    setOrder(null)
    if (!typed) return
    let stale = false
    const look = async () => {
      try {
        const found = await quote({ code, side, amount: typed, value: await issuerValue(code) })
        if (stale) return
        setOrder(found)
        setProblem(found ? '' : 'Nobody is offering to trade that right now. Try again shortly.')
      } catch (error) {
        if (!stale) setProblem(error.message)
      }
    }
    const soon = setTimeout(look, 500)
    const again = setInterval(() => !document.hidden && !signing.current && look(), 20_000)
    return () => {
      stale = true
      clearTimeout(soon)
      clearInterval(again)
    }
  }, [code, side, typed])

  const type = (value) => {
    setAmount(value)
    setDone(null)
  }
  const change = (to) => {
    setSide(to)
    type('')
  }
  const confirm = async (event) => {
    event.preventDefault()
    if (!current?.fair || !agreed) return
    signing.current = true
    setBusy(true)
    setProblem('')
    try {
      const hash = await swap({ wallet: await mainWallet(), order: current })
      type('')
      setDone(hash)
    } catch (error) {
      setProblem(error.message)
    } finally {
      signing.current = false
      setBusy(false)
    }
  }

  const dollars = buying ? typed : current?.receive
  let worth = null
  try {
    if (dollars) worth = local(toUnits(typeof dollars === 'number' ? dollars.toFixed(7) : dollars))
  } catch {
    // not a number yet
  }
  const label = busy ? 'Check your wallet…'
    : !typed ? 'Enter an amount'
      : !current ? (problem ? 'No price yet' : 'Getting the price…')
        : !current.fair ? 'Price is too far from fair value'
          : !agreed ? 'Tick the box to continue'
            : `${buying ? 'Buy' : 'Sell'} ${code} with my wallet`

  return (
    <form className="panel deal-ticket" onSubmit={confirm} aria-label={`Buy or sell ${code}`}>
      <div className="head"><h2>{buying ? 'Buy' : 'Sell'} {code}</h2><span className="tag money">Real money</span></div>
      <div className="switch wide" role="group" aria-label="Buy or sell">
        <button type="button" aria-pressed={buying} onClick={() => change('buy')}>Buy</button>
        <button type="button" aria-pressed={!buying} onClick={() => change('sell')}>Sell</button>
      </div>
      <div className="well">
        <label className="ask" htmlFor="bill-amount">You pay</label>
        <div className="amount">
          <input id="bill-amount" inputMode="decimal" autoComplete="off" placeholder="0" value={amount} onChange={(e) => type(e.target.value)} />
          <span>{buying ? 'USDC' : code}</span>
        </div>
        {buying && (
          <div className="chips">
            {['1', '10', '50', '100'].map((v) => <button key={v} type="button" onClick={() => type(v)}>${v}</button>)}
          </div>
        )}
      </div>
      <div className="well" aria-live="polite">
        <p className="ask">You get about</p>
        <p className="out">{current ? show(current.receive, buying ? 4 : 2) : '0'} <span>{buying ? code : 'USDC'}</span></p>
        {worth && current && <p className="note">{worth}</p>}
      </div>
      {current && (
        <dl className="rows">
          <div><dt>Price for one {code}</dt><dd>${show(current.each, 4)}</dd></div>
          <div><dt>Issuer's value</dt><dd>${show(current.value, 4)}</dd></div>
          <div><dt>Beeline fee</dt><dd>None</dd></div>
        </dl>
      )}
      {current && !current.fair && <p className="problem" role="alert">This price is {show(current.worse * 100, 1)}% worse than the issuer's value. Beeline stops at {WORST * 100}%. Try a smaller amount.</p>}
      {problem && <p className="problem" role="alert">{problem}</p>}
      {done && <p className="success" role="status">Done. It is in your wallet. <a href={`https://stellar.expert/explorer/public/tx/${done}`} target="_blank" rel="noreferrer">View receipt</a></p>}
      <label className="agree">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>This is my own money. Beeline is not audited. I may hold this under <a href="https://support.etherfuse.com/articles/3574756725-where-stablebonds-are-available" target="_blank" rel="noreferrer">Etherfuse's country rules</a>, and Etherfuse can take it back.</span>
      </label>
      <button type="submit" className="primary large full" disabled={busy || !current?.fair || !agreed}>{label}</button>
      <p className="note">Uses your own wallet on Stellar's main network, not your test account. Beeline never holds your money.</p>
    </form>
  )
}
