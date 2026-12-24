import { format } from '../../shared/testnet.js'
import { market } from './useMarket.js'
import { getTestMoney, practiceWallet, varialWallet } from './wallet.js'

const short = (address) => `${address.slice(0, 5)}…${address.slice(-4)}`

export function WalletBar({ wallet, setWallet, account, busy, run }) {
  const topUp = (signer, done) => run('Getting test money…', (report) => getTestMoney(signer, market.fund, report), done)

  if (!wallet) {
    const practise = async () => {
      const signer = practiceWallet(true)
      setWallet(signer)
      await topUp(signer, 'Your practice wallet is ready. Place an order below.')
    }
    const connect = () => run('Waiting for Varial…', async () => setWallet(await varialWallet()), 'Varial is connected.')
    return (
      <div className="wallet">
        <button className="primary" disabled={busy} onClick={practise}>Use a practice wallet</button>
        <button disabled={busy} onClick={connect}>Connect Varial</button>
      </div>
    )
  }
  return (
    <div className="wallet">
      <dl>
        <div><dt>{wallet.kind === 'practice' ? 'Practice wallet' : 'Varial'}</dt><dd title={wallet.address}>{short(wallet.address)}</dd></div>
        <div><dt>Fund tokens</dt><dd>{account ? format(account.tokens) : '…'}</dd></div>
        <div><dt>USDC</dt><dd>{account ? format(account.usdc) : '…'}</dd></div>
      </dl>
      <button disabled={busy} onClick={() => topUp(wallet, 'You have more test money.')}>Get test money</button>
      {wallet.kind === 'varial' && <button disabled={busy} onClick={() => setWallet(practiceWallet())}>Disconnect</button>}
    </div>
  )
}
