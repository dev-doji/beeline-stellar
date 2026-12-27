import { useEffect, useRef, useState } from 'react'
import { toUnits } from '../../shared/testnet.js'
import { useLocal } from './currency.js'
import { WORST, balances, issuerValue, mainWallet, quote, send, swap } from './mainnet.js'
import { Field, Pill, Tabs, dollars, trim } from './parts.jsx'
import { Coin } from './ui.jsx'

const show = (n, places) => n.toLocaleString('en', { minimumFractionDigits: places, maximumFractionDigits: places })
const receipt = (hash) => `https://stellar.expert/explorer/public/tx/${hash}`

/** Buy, sell or send a real bill from the user's own wallet. `held` is null until they show their balance. */
export function RealBills({ code, held, refresh, showBalance }) {
  const [view, setView] = useState('buy')
  return (
    <section className="panel trade-card" aria-label={`Trade ${code}`}>
      <div className="head"><span className="tag money">Real money</span>{!held && <button type="button" className="max" onClick={showBalance}>Show my balance</button>}</div>
      <Tabs value={view} onChange={setView} />
      {(view === 'buy' || view === 'sell') && <Swap key={view + code} code={code} side={view} held={held} refresh={refresh} />}
      {view === 'transfer' && <Send key={code} code={code} held={held} refresh={refresh} />}
      {view === 'borrow' && (
        <>
          <p>Borrowing against real bills is not available yet.</p>
          <p className="note">You can borrow against stock funds on the test network.</p>
          <a className="button" href="#/borrow">Go to Borrow</a>
        </>
      )}
      <p className="note">Uses your own wallet on Stellar's main network, not your test account. Beeline never holds your money.</p>
    </section>
  )
}

const token = (code) => <Pill coin={<Coin code={code} />} label={code} />

function Swap({ code, side, held, refresh }) {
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
  const [from, into] = buying ? ['USDC', code] : [code, 'USDC']
  // A price only counts for exactly what it was asked about.
  const current = order && order.amount === typed ? order : null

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
      refresh()
    } catch (error) {
      setProblem(error.message)
    } finally {
      signing.current = false
      setBusy(false)
    }
  }

  let worth = ''
  try {
    const money = buying ? typed : current?.receive.toFixed(7)
    if (current && money) worth = local(toUnits(money)) ?? ''
  } catch {
    // not a number yet
  }
  const label = busy ? 'Check your wallet…'
    : !typed ? 'Enter amount'
      : !current ? (problem ? 'No price yet' : 'Getting the price…')
        : !current.fair ? 'Price is too far from fair value'
          : !agreed ? 'Tick the box to continue'
            : `${buying ? 'Buy' : 'Sell'} ${code} with my wallet`

  return (
    <form className="trade-box" onSubmit={confirm}>
      <Field id="bill-amount" label={buying ? 'You pay' : 'You sell'} value={amount} onChange={type} token={token(from)}
        hint={held ? `Available: ${held[from]} ${from}` : buying ? 'Try $1' : ''} onMax={held && Number(held[from]) > 0 ? () => type(trim(held[from])) : undefined} />
      <Field id="bill-receive" label="You receive about" value={current ? show(current.receive, buying ? 4 : 2) : ''} token={token(into)} hint={worth} />
      {current && (
        <dl className="rows">
          <div><dt>Price for one {code}</dt><dd>{dollars(current.each, 4)}</dd></div>
          <div><dt>Issuer's value</dt><dd>{dollars(current.value, 4)}</dd></div>
          <div><dt>Beeline fee</dt><dd>None</dd></div>
        </dl>
      )}
      {current && !current.fair && <p className="problem" role="alert">This price is {show(current.worse * 100, 1)}% worse than the issuer's value. Beeline stops at {WORST * 100}%. Try a smaller amount.</p>}
      {problem && <p className="problem" role="alert">{problem}</p>}
      {done && <p className="success" role="status">Done. It is in your wallet. <a href={receipt(done)} target="_blank" rel="noreferrer">View receipt</a></p>}
      <label className="agree">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>This is my own money. Beeline is not audited. I may hold this under <a href="https://support.etherfuse.com/articles/3574756725-where-stablebonds-are-available" target="_blank" rel="noreferrer">Etherfuse's country rules</a>, and Etherfuse can take it back.</span>
      </label>
      <button type="submit" className="primary large full" disabled={busy || !current?.fair || !agreed}>{label}</button>
    </form>
  )
}

function Send({ code, held, refresh }) {
  const [amount, setAmount] = useState('')
  const [to, setTo] = useState('')
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [done, setDone] = useState(null)
  const typed = amount.trim()
  const address = to.trim()
  const ready = typed && address.length === 56

  const confirm = async (event) => {
    event.preventDefault()
    if (!ready || !sure) return
    setBusy(true)
    setProblem('')
    try {
      const hash = await send({ wallet: await mainWallet(), code, amount: typed, to: address })
      setAmount('')
      setTo('')
      setSure(false)
      setDone(hash)
      refresh()
    } catch (error) {
      setProblem(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="trade-box" onSubmit={confirm}>
      <Field id="bill-send" label="You send" value={amount} onChange={(v) => { setAmount(v); setDone(null) }} token={token(code)}
        hint={held ? `Available: ${held[code]} ${code}` : ''} onMax={held && Number(held[code]) > 0 ? () => setAmount(trim(held[code])) : undefined} />
      <div className="well">
        <label className="ask" htmlFor="bill-to">To this Stellar address</label>
        <input id="bill-to" className="address-input" autoComplete="off" spellCheck="false" placeholder="G…" value={to}
          onChange={(e) => { setTo(e.target.value); setSure(false) }} />
      </div>
      {problem && <p className="problem" role="alert">{problem}</p>}
      {done && <p className="success" role="status">Sent. <a href={receipt(done)} target="_blank" rel="noreferrer">View receipt</a></p>}
      <label className="agree">
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />
        <span>I checked the address. This sends real bills and cannot be undone.</span>
      </label>
      <button type="submit" className="primary large full" disabled={busy || !ready || !sure}>
        {busy ? 'Check your wallet…' : !typed ? 'Enter amount' : address.length !== 56 ? 'Enter an address' : !sure ? 'Tick the box' : 'Transfer'}
      </button>
    </form>
  )
}
