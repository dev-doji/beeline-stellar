// A wallet does not let a website change its network. The next best thing: say how to switch,
// watch for it, and carry on as soon as it is done, so nothing has to be pressed again.

/**
 * Returns once the wallet is on `passphrase`. `ask` shows the request and returns a way to take it
 * down; it is given a function to call if the person closes it.
 */
export async function onNetwork({ wallet, passphrase, name, ask, every = 1000, tries = 90 }) {
  const right = async () => (await wallet.getNetwork()).networkPassphrase === passphrase
  if (await right()) return
  let closed = false
  const takeDown = ask(`Your wallet is on another network. Open Varial, press the network name at the top and choose ${name}. Beeline carries on by itself.`, () => { closed = true })
  try {
    for (let i = 0; i < tries && !closed; i++) {
      await new Promise((later) => setTimeout(later, every))
      if (await right()) return
    }
    throw new Error(`Switch your wallet to ${name}, then try again.`)
  } finally {
    takeDown()
  }
}
