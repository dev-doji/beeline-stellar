import { contractLink } from '../../shared/testnet.js'
import market from '../../deployments/testnet.json'
import './brand.css'
import './landing.css'

import { REAL } from './assets.js'
import { realFunds } from './real.js'

const table = document.querySelector('#real-funds')
const cell = (text) => Object.assign(document.createElement('td'), { textContent: text })
realFunds().then((funds) => {
  table.replaceChildren(...Object.entries(REAL).map(([test, { code, name }]) => {
    const row = document.createElement('tr')
    const first = document.createElement('td')
    first.append(Object.assign(document.createElement('a'), { href: funds[test].link, textContent: `${code} · ${name}`, target: '_blank', rel: 'noreferrer' }))
    row.append(first, cell(funds[test].holders.toLocaleString('en')), cell(funds[test].offers.toLocaleString('en')))
    return row
  }))
}, () => {
  table.querySelector('td').textContent = 'Stellar mainnet could not be reached. Try again later.'
})

for (const link of document.querySelectorAll('[data-contract]')) link.href = contractLink(market[link.dataset.contract])
