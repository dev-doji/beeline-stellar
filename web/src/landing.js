import { contractLink } from '../../shared/testnet.js'
import market from '../../deployments/testnet.json'
import './brand.css'
import './landing.css'

for (const link of document.querySelectorAll('[data-contract]')) link.href = contractLink(market[link.dataset.contract])
