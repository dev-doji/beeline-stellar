import { useEffect, useRef, useState } from 'react'
import { hasAccount, hasVarial } from './wallet.js'

/** One window to sign in: the user's own Stellar wallet, or an account made here with nothing to install. */
export function SignIn({ open, onClose, start, connect }) {
  const box = useRef(null)
  const [found, setFound] = useState(null)

  useEffect(() => {
    if (!open) return box.current.close()
    box.current.showModal()
    hasVarial().then(setFound, () => setFound(false))
  }, [open])

  const pick = (way) => () => {
    onClose()
    way()
  }
  return (
    <dialog ref={box} className="sign-in" aria-labelledby="sign-in-title" onClose={onClose}
      onClick={(e) => e.target === box.current && onClose()}>
      <div>
        <header>
          <h2 id="sign-in-title">Sign in</h2>
          <button type="button" className="shut" onClick={onClose} aria-label="Close">×</button>
        </header>
        <button type="button" className="way" onClick={pick(connect)}>
          <i aria-hidden="true">V</i>
          <span><strong>Varial wallet</strong><small>Formerly Freighter. You approve each step.</small></span>
          {found !== null && <em>{found ? 'Installed' : 'Not found'}</em>}
        </button>
        <button type="button" className="way" onClick={pick(start)}>
          <i aria-hidden="true">+</i>
          <span><strong>{hasAccount() ? 'Continue without a wallet' : 'Start free without a wallet'}</strong>
            <small>{hasAccount() ? 'Your test account is still in this browser.' : 'A test account kept in this browser. Nothing to install.'}</small></span>
        </button>
        {found === false && <p className="note">No wallet? <a href="https://www.freighter.app" target="_blank" rel="noreferrer">Get Varial</a>, set it to Test Net and reload.</p>}
      </div>
    </dialog>
  )
}
