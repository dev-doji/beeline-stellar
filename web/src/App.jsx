import { useCallback, useEffect, useRef, useState } from 'react'
import { ToastContainer, toast } from 'react-toastify'
import { Markets } from './Markets.jsx'
import { Bills } from './Bills.jsx'
import { Borrow } from './Borrow.jsx'
import { Earn } from './Earn.jsx'
import { Listings } from './Listings.jsx'
import { Portfolio } from './Portfolio.jsx'
import { Header } from './Header.jsx'
import { SignIn } from './SignIn.jsx'
import { Summary } from './Summary.jsx'
import { Sidebar } from './Sidebar.jsx'
import { SaleCard } from './SaleCard.jsx'
import { useAutoSale } from './sale.js'
import { working } from './notify.jsx'
import { TradeView } from './TradeView.jsx'
import { market, useMarket, useNow } from './useMarket.js'
import { connectWallet, getTestMoney, isReady, openAccount, reconnectWallet } from './wallet.js'

/** Say what went wrong without the network's own wording. The app's own messages are already plain. */
function plain(error) {
  const text = error?.message ?? ''
  if (/fetch|network ?error|timeout|status code (5\d\d|429)|ECONN|queue full/i.test(text)) {
    return 'The connection to Stellar dropped. Check your balance before you try again, in case it went through.'
  }
  return text || 'Something went wrong. Try again.'
}

const PAGES = { listings: Listings, markets: Markets, bills: Bills, borrow: Borrow, earn: Earn, portfolio: Portfolio }

/** `#/`, `#/asset/CODE`, or one of the pages above. */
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
  const [signing, setSigning] = useState(false)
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
    const notice = working(doing)
    let finish
    try {
      const result = await action((next) => {
        setBusy(next)
        notice.progress(next)
      })
      const text = typeof done === 'function' ? done(result) : done
      finish = () => notice.done(text, result?.hash)
      return true
    } catch (error) {
      console.error(error)
      finish = () => notice.failed(plain(error))
      return false
    } finally {
      await latest.current().catch(console.error)
      finish()
      setBusy('')
    }
  }, [])

  useEffect(() => {
    if (offline) toast.error("Can't reach the market right now. Trying again…", { toastId: 'offline', autoClose: false })
    else toast.dismiss('offline')
  }, [offline])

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

  useAutoSale({ wallet, state, account, now, busy: Boolean(busy), run })

  const shared = { state, account, wallet, now, busy: Boolean(busy), run, signIn: () => setSigning(true), getMoney }
  // #/asset/CODE is one fund's page. Anything else that is not a page is the list of funds.
  const asset = route.page === 'asset' ? market.assets.find((a) => a.code === route.code) ?? market.assets[0] : null
  const Page = PAGES[route.page] ?? Markets
  return (
    <div className="shell">
      <Sidebar route={route} />
      <div className="content">
      <Header real={route.page === 'bills'} wallet={wallet} setWallet={setWallet} signIn={shared.signIn} connect={connect} getMoney={getMoney} busy={Boolean(busy)} />
      <main>
          {route.page === 'portfolio' && <Summary {...shared} />}
          <SaleCard {...shared} />
          {asset ? <TradeView key={asset.code} asset={asset} tab={route.tab} {...shared} /> : <Page {...shared} {...(route.page === 'bills' && { code: route.code })} />}
      </main>
      <footer className="foot-links">
        <a href="/#how">How it works</a>
        <a href="https://github.com/dev-doji/beeline-stellar" target="_blank" rel="noreferrer">For developers</a>
      </footer>
      </div>
      <SignIn open={signing} onClose={() => setSigning(false)} start={start} connect={connect} />
      <ToastContainer position="top-right" pauseOnFocusLoss={false} newestOnTop aria-label="Notifications" />
    </div>
  )
}
