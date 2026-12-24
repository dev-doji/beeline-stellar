import { format } from '../../shared/testnet.js'
import { connectWallet, forgetWallet, getTestMoney } from './wallet.js'

const short = (address) => `${address.slice(0, 5)}…${address.slice(-4)}`

export function WalletBar({ wallet, setWallet, account, busy, run }) {
  const topUp = (signer, done) => run('Getting test money…', (report) => getTestMoney(signer, report), done)

  if (!wallet) {
    const connect = () => run('Waiting for your wallet…', async () => setWallet(await connectWallet()), 'Wallet connected.')
    return (
      <div className="wallet">
        <p className="note">
          Use your own testnet wallet: <a href="https://www.freighter.app" target="_blank" rel="noreferrer">get Varial</a>, set it to Testnet.
        </p>
        <button className="primary" disabled={busy} onClick={connect}>Connect wallet</button>
      </div>
    )
  }
  const disconnect = () => {
    forgetWallet()
    setWallet(null)
  }
  return (
    <div className="wallet">
      <dl>
        <div><dt>Your wallet</dt><dd title={wallet.address}>{short(wallet.address)}</dd></div>
        <div><dt>BTBILL</dt><dd>{account ? format(account.tokens) : '…'}</dd></div>
        <div><dt>USDC</dt><dd>{account ? format(account.usdc) : '…'}</dd></div>
      </dl>
      <button disabled={busy} onClick={() => topUp(wallet, 'You have more test money.')}>Get test money</button>
      <button disabled={busy} onClick={disconnect}>Disconnect</button>
    </div>
  )
}
