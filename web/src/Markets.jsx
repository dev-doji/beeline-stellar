import { format } from '../../shared/testnet.js'
import { FundTable } from './FundTable.jsx'
import { RealFunds } from './RealFunds.jsx'

export const money = (units, decimals = 2) => (units === undefined || units === null ? '—' : `$${format(units, decimals)}`)

export function Markets({ state, account }) {
  return (
    <div className="view">
      <header>
        <h1>Stock funds</h1>
        <p className="lead">A fund is one thing you buy that holds many companies. Choose one to see how it has done.</p>
      </header>
      <FundTable state={state} account={account} />
      <RealFunds />
    </div>
  )
}
