import { useCallback, useState } from 'react'
import { UNIT, call, contractLink, txLink } from '../../shared/testnet.js'
import { OrderForm } from './OrderForm.jsx'
import { Orders } from './Orders.jsx'
import { RoundPanel } from './RoundPanel.jsx'
import { WalletBar } from './WalletBar.jsx'
import { market, useMarket, useNow } from './useMarket.js'
import { getTestMoney, practiceBuyer, practiceWallet } from './wallet.js'

const BUYER_CASH = 1000n * UNIT
const BUYER_STEP = 4

export function App() {
  const [wallet, setWallet] = useState(() => practiceWallet())
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState(null)
  const { state, account, offline, refresh } = useMarket(wallet?.address)
  const now = useNow(state?.clockGap)

  /** Run one action at a time, say what is happening, then show the result or the reason it failed. */
  const run = useCallback(async (doing, action, done) => {
    setBusy(doing)
    setNotice(null)
    try {
      const result = await action(setBusy)
      setNotice({ text: done, hash: result?.hash })
      return true
    } catch (error) {
      setNotice({ text: error.message || 'Something went wrong. Try again.', failed: true })
      return false
    } finally {
      await refresh()
      setBusy('')
    }
  }, [refresh])

  const send = (doing, method, args, done) => run(doing, () => call(market.exit, method, args, wallet), done)

  const addBuyer = () => run('Adding a practice buyer…', async (report) => {
    const buyer = practiceBuyer()
    const order = { from: buyer.address, cash: BUYER_CASH, min_step: BUYER_STEP }
    try {
      return await call(market.exit, 'buy', order, buyer)
    } catch {
      await getTestMoney(buyer, market.fund, (step) => report(`Practice buyer: ${step}`)) // first use, or out of money
      return call(market.exit, 'buy', order, buyer)
    }
  }, 'A practice buyer offered $1,000, wanting 0.20% off.')

  const shared = { state, account, wallet, now, busy: Boolean(busy), send }
  return (
    <>
      <p className="banner">Testnet. The fund and its value are stand-ins. Nothing here is worth money.</p>
      <nav className="nav" aria-label="Main">
        <a className="brand" href="/"><span><img src="/mark.svg" alt="" /></span>Beeline</a>
        <i className="rule" aria-hidden="true" />
        <a className="button optional" href="/#how">How it works</a>
      </nav>
      <header className="top">
        <div>
          <h1>Trade this round.</h1>
          <p>Sell your fund tokens for USDC. Every accepted seller in a round gets the same price.</p>
        </div>
        <WalletBar wallet={wallet} setWallet={setWallet} account={account} busy={Boolean(busy)} run={run} />
      </header>

      <div className="status" role="status" aria-live="polite">
        {busy && <p className="working">{busy}</p>}
        {!busy && notice && (
          <p className={notice.failed ? 'failed' : 'done'}>
            {notice.text} {notice.hash && <a href={txLink(notice.hash)} target="_blank" rel="noreferrer">See transaction</a>}
          </p>
        )}
        {offline && <p className="failed">Can't reach Stellar testnet. Trying again…</p>}
      </div>

      <main>
        {state ? <RoundPanel {...shared} addBuyer={addBuyer} /> : <section className="panel loading">Loading the market…</section>}
        <OrderForm {...shared} />
        <Orders {...shared} />
      </main>

      <footer>
        <a href={contractLink(market.exit)} target="_blank" rel="noreferrer">Market contract</a>
        <a href={contractLink(market.fund)} target="_blank" rel="noreferrer">Fund token (stand-in)</a>
        <a href={contractLink(market.navFeed)} target="_blank" rel="noreferrer">Fund value feed (stand-in)</a>
      </footer>
    </>
  )
}
