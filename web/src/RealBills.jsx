import { useState } from 'react'
import { Dropdown } from './Dropdown.jsx'
import { WORST, issuerValue, mainWallet, quote, swap } from './mainnet.js'

const show = (n, places) => n.toLocaleString('en', { minimumFractionDigits: places, maximumFractionDigits: places })

/** Buy or sell the real bills with real USDC, from the user's own wallet. */
export function RealBills() {
  const [code, setCode] = useState('USTRY')
  const [side, setSide] = useState('buy')
  const [amount, setAmount] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [order, setOrder] = useState(null)
  const [note, setNote] = useState(null)
  const [busy, setBusy] = useState(false)
  const buying = side === 'buy'

  const change = (set) => (value) => {
    set(value)
    setOrder(null) // a quote is only good for what it was asked about
    setNote(null)
  }
  const attempt = async (work) => {
    setBusy(true)
    setNote(null)
    try {
      await work()
    } catch (error) {
      setNote({ bad: true, text: error.message })
    } finally {
      setBusy(false)
    }
  }
  const check = (event) => {
    event.preventDefault()
    attempt(async () => {
      const found = await quote({ code, side, amount: amount.trim(), value: await issuerValue(code) })
      if (!found) throw new Error('Nobody is offering to trade that right now.')
      setOrder(found)
    })
  }
  const confirm = () => attempt(async () => {
    const hash = await swap({ wallet: await mainWallet(), order })
    setOrder(null)
    setAmount('')
    setNote({ text: 'Done. It is in your wallet.', hash })
  })

  return (
    <section className="panel bill form-card" aria-labelledby="real-title">
      <h2 id="real-title">Buy or sell with real USDC <span className="tag money">Real money</span></h2>
      <p className="note">
        This uses your own Stellar wallet on the main network, not your test account. Beeline never holds your money
        and takes no fee on this.
      </p>
      <form onSubmit={check}>
        <div className="field">I want to
          <Dropdown label="Buy or sell" value={side} onChange={change(setSide)} options={[{ value: 'buy', label: 'Buy with USDC' }, { value: 'sell', label: 'Sell for USDC' }]} />
        </div>
        <div className="field">Bill
          <Dropdown label="Which bill" value={code} onChange={change(setCode)} options={[{ value: 'USTRY', label: 'US Treasury (USTRY)' }, { value: 'CETES', label: 'Mexican government (CETES)' }]} />
        </div>
        <label>{buying ? 'How much USDC?' : `How many ${code}?`}
          <input inputMode="decimal" value={amount} onChange={(e) => change(setAmount)(e.target.value)} placeholder={buying ? '10' : '5'} />
        </label>
        <label className="agree">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>This is my own money. Beeline has not been audited. I am allowed to hold these under
            {' '}<a href="https://support.etherfuse.com/articles/3574756725-where-stablebonds-are-available" target="_blank" rel="noreferrer">Etherfuse's country rules</a>,
            and Etherfuse can take the tokens back.</span>
        </label>
        {!order && <button type="submit" className="primary large full" disabled={busy || !agreed || !amount.trim()}>{busy ? 'Checking…' : 'Check the price'}</button>}
      </form>
      {order && (
        <>
          <p className="answer" role="status">
            {buying ? <>You pay <strong>{order.amount} USDC</strong> and get about <strong>{show(order.receive, 4)} {code}</strong>.</>
              : <>You sell <strong>{order.amount} {code}</strong> and get about <strong>{show(order.receive, 2)} USDC</strong>.</>}
            {' '}That is ${show(order.each, 4)} each; Etherfuse values one at ${show(order.value, 4)}.
          </p>
          {order.fair
            ? <button type="button" className="primary large full" disabled={busy || !agreed} onClick={confirm}>{busy ? 'Waiting for your wallet…' : 'Confirm in my wallet'}</button>
            : <p className="problem" role="alert">That is {show(order.worse * 100, 1)}% worse than fair value, so Beeline will not send it (the limit is {WORST * 100}%). There are not enough offers: try a much smaller amount.</p>}
        </>
      )}
      {note && <p className={note.bad ? 'problem' : 'answer'} role="alert">{note.text}{note.hash && <> <a href={`https://stellar.expert/explorer/public/tx/${note.hash}`} target="_blank" rel="noreferrer">View receipt</a></>}</p>}
    </section>
  )
}
