// Every offline test: the reference model, the contracts, and the cross-check between them.
import { spawnSync } from 'node:child_process'

const python = process.platform === 'win32' ? 'python' : 'python3'
const steps = [
  ['Reference model', python, ['-m', 'unittest', 'discover', '-s', 'model']],
  ['Cross-check rounds are current', python, ['model/vectors.py', '--check']],
  ['Shared JavaScript', process.execPath, ['--test', 'shared/testnet.test.js', 'api/switch.test.js', 'web/src/mainnet.test.js', 'web/src/market-hours.test.js', 'web/src/network.test.js']],
  ['Contracts', 'cargo', ['test', '--workspace']]
]
for (const [name, command, args] of steps) {
  console.log(`\n== ${name}`)
  if (spawnSync(command, args, { stdio: 'inherit' }).status !== 0) process.exit(1)
}
