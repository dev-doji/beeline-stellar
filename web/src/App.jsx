import { useCallback, useEffect, useState } from 'react'
import { UNIT, call, contractLink, txLink } from '../../shared/testnet.js'
import { Asset } from './Asset.jsx'
import { Markets } from './Markets.jsx'
import { Portfolio } from './Portfolio.jsx'
import { WalletBar } from './WalletBar.jsx'
import { market, useMarket, useNow } from './useMarket.js'
import { approve, getTestMoney, reconnectWallet, testBuyer } from './wallet.js'

const BUYER_CASH = 1000n * UNIT
const BUYER_STEP = 4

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
  const route = useRoute()

  useEffect(() => {
    reconnectWallet().then((found) => found && setWallet(found), () => {}) // the Connect button says what is wrong
  }, [])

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

  const getApproved = (asset) => run(`Getting approval for ${asset.code}…`, (report) => approve(wallet, asset, report),
    `You are approved to hold ${asset.code}, and have some test units.`)

  const addBuyer = () => run('Adding a test buyer…', async (report) => {
    const buyer = testBuyer()
    const order = { from: buyer.address, cash: BUYER_CASH, min_step: BUYER_STEP }
    try {
      return await call(market.exit, 'buy', order, buyer)
    } catch {
      await getTestMoney(buyer, (step) => report(`Test buyer: ${step}`)) // first use, or out of money
      return call(market.exit, 'buy', order, buyer)
    }
  }, 'A test buyer offered $1,000, wanting 0.20% off.')

  const shared = { state, account, wallet, now, busy: Boolean(busy), send, run, getApproved, addBuyer }
  const asset = route.page === 'asset' && market.assets.find((a) => a.code === route.code)
  const here = (page) => (route.page === page || (page === '' && route.page === 'asset') ? 'page' : undefined)
  return (
    <>
      <p className="banner">Testnet. The assets and their values are made up. Nothing here is worth money.</p>
      <nav className="nav" aria-label="Main">
        <a className="brand" href="/"><span><img src="/beeline-mark.svg" alt="" /></span>Beeline</a>
        <i className="rule" aria-hidden="true" />
        <a className="button" href="#/" aria-current={here('')}>Markets</a>
        <a className="button" href="#/portfolio" aria-current={here('portfolio')}>Portfolio</a>
      </nav>

      <div className="bar">
        <WalletBar wallet={wallet} setWallet={setWallet} account={account} busy={Boolean(busy)} run={run} />
      </div>

      <div className="status" role="status" aria-live="polite">
        {busy && <p className="working">{busy}</p>}
        {!busy && notice && (
          <p className={notice.failed ? 'failed' : 'done'}>
            {notice.text} {notice.hash && <a href={txLink(notice.hash)} target="_blank" rel="noreferrer">See transaction</a>}
          </p>
        )}
        {offline && <p className="failed">Can't reach Stellar testnet. Trying again…</p>}
      </div>

      {asset ? <Asset key={asset.code} asset={asset} tab={route.tab} {...shared} />
        : route.page === 'portfolio' ? <Portfolio {...shared} />
          : <Markets {...shared} />}

      <footer>
        <a href={contractLink(market.exit)} target="_blank" rel="noreferrer">Exit round contract</a>
        <a href={contractLink(market.gate)} target="_blank" rel="noreferrer">Approval desk (stand-in)</a>
        <a href={contractLink(market.navFeed)} target="_blank" rel="noreferrer">Value feed (stand-in)</a>
      </footer>
    </>
  )
}
