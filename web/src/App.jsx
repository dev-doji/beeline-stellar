import { useCallback, useEffect, useRef, useState } from 'react'
import { UNIT, call, txLink } from '../../shared/testnet.js'
import { Markets } from './Markets.jsx'
import { Portfolio } from './Portfolio.jsx'
import { Rail } from './Rail.jsx'
import { Sidebar } from './Sidebar.jsx'
import { TradeView } from './TradeView.jsx'
import { market, useMarket, useNow } from './useMarket.js'
import { connectWallet, getTestMoney, isReady, openAccount, reconnectWallet, testBuyer } from './wallet.js'

const BUYER_CASH = 1000n * UNIT
const BUYER_STEP = 4

/** Say what went wrong without the network's own wording. The app's own messages are already plain. */
function plain(error) {
  const text = error?.message ?? ''
  if (/fetch|network ?error|timeout|status code (5\d\d|429)|ECONN|queue full/i.test(text)) {
    return 'The connection to Stellar dropped. Check your balance before you try again, in case it went through.'
  }
  return text || 'Something went wrong. Try again.'
}

/** `#/`, `#/asset/CODE`, `#/asset/CODE/exit` or `#/portfolio`. */
function useRoute() {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const change = () => {
      setHash(window.location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const [page = '', code, tab] = hash.replace(/^#\/?/, '').split('/')
  return { page, code, tab }
}

export function App() {
  const [wallet, setWallet] = useState(null)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState(null)
  const { state, account, offline, refresh } = useMarket(wallet?.address)
  const now = useNow(state?.clockGap)
  const latest = useRef(refresh) // opening an account changes what to refresh while the action still runs
  useEffect(() => { latest.current = refresh }, [refresh])
  const route = useRoute()

  useEffect(() => {
    reconnectWallet().then((found) => found && setWallet(found), () => {}) // the Connect button says what is wrong
  }, [])

  /** Run one action at a time, say what is happening, then show the result or the reason it failed.
   * `done` is the message, or a function that makes it from the result. */
  const run = useCallback(async (doing, action, done) => {
    setBusy(doing)
    setNotice(null)
    try {
      const result = await action(setBusy)
      setNotice({ text: typeof done === 'function' ? done(result) : done, hash: result?.hash })
      return true
    } catch (error) {
      console.error(error)
      setNotice({ text: plain(error), failed: true })
      return false
    } finally {
      await latest.current()
      setBusy('')
    }
  }, [])

  const send = (doing, method, args, done) => run(doing, () => call(market.exit, method, args, wallet), done)

  /** One tap: a real testnet account with test money in it. Coming back opens the same one. */
  const start = () => run('Opening your account…', async (report) => {
    const mine = openAccount()
    setWallet(mine)
    if (await isReady(mine)) return { text: 'Welcome back.' }
    await getTestMoney(mine, report)
    return { text: 'You are ready. Your account has test money in it, so try buying something.' }
  }, (result) => result.text)

  const connect = () => run('Waiting for your wallet…', async () => setWallet(await connectWallet()), 'Wallet connected.')
  const getMoney = () => run('Adding test money…', (report) => getTestMoney(wallet, report), 'Test money added.')

  const addBuyer = () => run('Adding a test buyer…', async (report) => {
    const buyer = testBuyer()
    const order = { from: buyer.address, cash: BUYER_CASH, min_step: BUYER_STEP }
    try {
      return await call(market.exit, 'buy', order, buyer)
    } catch {
      await getTestMoney(buyer, (step) => report(`Test buyer: ${step}`)) // first use, or out of money
      return call(market.exit, 'buy', order, buyer)
    }
  }, 'A test buyer joined with $1,000.')

  const shared = { state, account, wallet, now, busy: Boolean(busy), send, run, addBuyer, start, connect, getMoney }
  // Anything that is not the markets or portfolio page is the dashboard for one asset.
  const asset = route.page === 'markets' || route.page === 'portfolio'
    ? null
    : market.assets.find((a) => a.code === route.code) ?? market.assets[0]
  return (
    <>
      <p className="banner">Test version. The money and funds here are not real.</p>
      <div className="shell">
        <Sidebar route={route} />
        <main>
          <div className="status" role="status" aria-live="polite">
            {busy && <p className="working">{busy}</p>}
            {!busy && notice && (
              <p className={notice.failed ? 'failed' : 'done'}>
                {notice.text} {notice.hash && <a href={txLink(notice.hash)} target="_blank" rel="noreferrer">View receipt</a>}
              </p>
            )}
            {offline && <p className="failed">Can't reach the market right now. Trying again…</p>}
          </div>
          {asset ? <TradeView key={asset.code} asset={asset} tab={route.tab} {...shared} />
            : route.page === 'portfolio' ? <Portfolio {...shared} />
              : <Markets {...shared} />}
        </main>
        <Rail wallet={wallet} setWallet={setWallet} start={start} connect={connect} getMoney={getMoney} state={state} account={account} selected={asset?.code}
          busy={Boolean(busy)} />
      </div>
    </>
  )
}
