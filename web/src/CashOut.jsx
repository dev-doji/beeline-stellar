import { useEffect, useState } from 'react'
import { Dropdown } from './Dropdown.jsx'

const call = async (input) => {
  const response = await fetch('/desk/switch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error)
  return body
}
const naira = (value) => `₦${Number(value).toLocaleString('en', { maximumFractionDigits: 0 })}`

/** Turn dollars into naira in a bank account, through Switch's sandbox. Shows nothing until a key is set. */
export function CashOut() {
  const [banks, setBanks] = useState(null)
  const [form, setForm] = useState({ amount: '10', bank: '', account: '' })
  const [holder, setHolder] = useState('')
  const [quote, setQuote] = useState(null)
  const [payment, setPayment] = useState(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const attempt = async (action) => {
    setBusy(true)
    setProblem('')
    try {
      await action()
    } catch (error) {
      setProblem(error.message || 'That did not work. Try again.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    call({ action: 'ready' })
      .then(({ ready }) => ready && call({ action: 'banks' }).then((found) => setBanks(found.banks)))
      .catch(() => {}) // without the server part the panel stays hidden
  }, [])
  if (!banks) return null

  const change = (field) => (event) => {
    setForm({ ...form, [field]: event.target.value })
    setHolder('')
    setQuote(null)
    setPayment(null)
  }
  const check = (event) => {
    event.preventDefault()
    attempt(async () => {
      const [{ name }, price] = await Promise.all([call({ action: 'name', ...form }), call({ action: 'quote', ...form })])
      setHolder(name)
      setQuote(price)
    })
  }

  return (
    <section className="panel cashout" aria-labelledby="cashout-title">
      <h2 id="cashout-title">Cash out to a Nigerian bank</h2>
      <p className="note">A trial run through Switch's sandbox. No money moves and your test cash stays where it is.</p>
      <form onSubmit={check}>
        <label>Amount in dollars<input inputMode="decimal" value={form.amount} onChange={change('amount')} /></label>
        <div className="field">Bank
          <Dropdown label="Bank" placeholder="Choose a bank" value={form.bank} // Switch's sandbox lists some codes twice.
            options={[...new Map(banks.map((b) => [b.code, { value: b.code, label: b.name }])).values()]}
            onChange={(bank) => change('bank')({ target: { value: bank } })} />
        </div>
        <label>Account number<input inputMode="numeric" maxLength={10} value={form.account} onChange={change('account')} /></label>
        <button type="submit" disabled={busy || !form.bank || form.account.length !== 10}>Check</button>
      </form>
      {problem && <p className="problem" role="alert">{problem}</p>}
      {quote && holder && !payment && (
        <>
          <p role="status"><strong>{holder}</strong> would get about <strong>{naira(quote.receive)}</strong>.</p>
          <button type="button" className="primary" disabled={busy}
            onClick={() => attempt(async () => setPayment(await call({ action: 'cashOut', ...form, holder })))}>Start cash out</button>
        </>
      )}
      {payment && (
        <>
          <p role="status">Trial payment {payment.status.replace(/_/g, ' ').toLowerCase()}.</p>
          {payment.status === 'AWAITING_DEPOSIT' && (
            <button type="button" disabled={busy}
              onClick={() => attempt(async () => setPayment({ ...payment, ...(await call({ action: 'arrived', reference: payment.reference })) }))}>
              Pretend the dollars arrived
            </button>
          )}
        </>
      )}
    </section>
  )
}
