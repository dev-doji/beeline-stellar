import { hasAccount } from './wallet.js'

/** The first thing a new person sees: one button that sets everything up. */
export function StartBox({ wallet, account, busy, start, connect, getMoney }) {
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
        <p>{hasAccount() ? 'Your account is still here.' : 'Nothing to install and no forms. We set up your account in under a minute.'}</p>
      </div>
      <div className="choices">
        <button className="primary large" disabled={busy} onClick={start}>{busy ? 'One moment…' : hasAccount() ? 'Continue' : 'Start free'}</button>
        <button type="button" className="link" disabled={busy} onClick={connect}>I have a Stellar wallet</button>
      </div>
    </section>
  )
}
