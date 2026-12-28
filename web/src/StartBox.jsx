import { hasAccount } from './wallet.js'

/** The first thing a new person sees: one button that sets everything up. */
export function StartBox({ wallet, account, busy, signIn, getMoney }) {
  const empty = Boolean(account && account.usdc === 0n && Object.values(account.assets).every((a) => a.units === 0n))
  if (wallet && (!empty || busy)) return null // still being set up, so not "empty" yet
  if (wallet) {
    return (
      <section className="box approve start">
        <div><h2>Your account is empty</h2><p>Add free test money to start buying.</p></div>
        <button className="primary large" disabled={busy} onClick={getMoney}>Add test money</button>
      </section>
    )
  }
  return (
    <section className="box approve start">
      <div>
        <h2>{hasAccount() ? 'Welcome back' : 'Try it with test money'}</h2>
        <p>{hasAccount() ? 'Your account is still here.' : 'Use your Stellar wallet, or start free with nothing to install.'}</p>
      </div>
      <button className="primary large" disabled={busy} onClick={signIn}>{busy ? 'One moment…' : 'Sign in'}</button>
    </section>
  )
}
