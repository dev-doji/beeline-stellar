import { useEffect, useState } from 'react'
import { REAL } from './assets.js'
import { realFunds } from './real.js'

/** The real tokens these test copies stand for, with what is on mainnet right now. */
export function RealFunds({ only }) {
  const [funds, setFunds] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let stopped = false
    realFunds().then((found) => !stopped && setFunds(found), () => !stopped && setFailed(true))
    return () => { stopped = true }
  }, [])
  const rows = Object.entries(REAL).filter(([test]) => !only || test === only)

  return (
    <section className="panel holdings scroll" aria-label="On Stellar mainnet">
      <h2>On Stellar mainnet now</h2>
      {failed ? <p className="note">Stellar mainnet could not be reached. Try again later.</p> : (
        <table>
          <thead><tr><th scope="col">Real token</th><th scope="col">Wallets approved</th><th scope="col">Open offers in USDC</th></tr></thead>
          <tbody>
            {rows.map(([test, { code, name }]) => (
              <tr key={test}>
                <td>{funds ? <a href={funds[test].link} target="_blank" rel="noreferrer" title={name}>{code}</a> : code}</td>
                <td>{funds ? funds[test].holders.toLocaleString('en') : '…'}</td>
                <td>{funds ? funds[test].offers.toLocaleString('en') : '…'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="note">
        Read live from Stellar. These are WisdomTree's tokens: Beeline has no tie to WisdomTree and cannot trade them. It trades labelled test copies.
      </p>
    </section>
  )
}
