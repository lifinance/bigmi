import { address, Psbt } from 'bitcoinjs-lib'
import { describe, expect, it } from 'vitest'
import { cancelTransaction } from './cancelTransaction.js'

const accountAddress = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'
const recipientAddress = '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2'

// Two inputs of 60_000 and 40_000 sats, paying 90_000 to a recipient and
// 9_000 back to the account: the original fee is 1_000 sats.
function createPsbt(): Psbt {
  const psbt = new Psbt()
  const accountScript = address.toOutputScript(accountAddress)
  for (const [index, value] of [60_000n, 40_000n].entries()) {
    psbt.addInput({
      hash: new Uint8Array(32).fill(index + 1),
      index,
      witnessUtxo: { script: accountScript, value },
    })
  }
  psbt.addOutput({ address: recipientAddress, value: 90_000n })
  psbt.addOutput({ address: accountAddress, value: 9_000n })
  return psbt
}

function getFee(psbt: Psbt): bigint {
  const inputTotal = psbt.data.inputs.reduce(
    (total, input) => total + (input.witnessUtxo?.value ?? 0n),
    0n
  )
  const outputTotal = psbt.txOutputs.reduce(
    (total, output) => total + output.value,
    0n
  )
  return inputTotal - outputTotal
}

describe('cancelTransaction', () => {
  it('sends everything back to the account and pays the fee increase', () => {
    const psbt = createPsbt()
    const cancelPsbt = cancelTransaction(psbt, accountAddress, 300n)

    // BIP125 rule 4: a replacement must pay more than the transaction it replaces.
    expect(getFee(cancelPsbt)).toBe(getFee(psbt) + 300n)
    expect(cancelPsbt.txOutputs).toHaveLength(1)
    expect(cancelPsbt.txOutputs[0].address).toBe(accountAddress)
    expect(cancelPsbt.txOutputs[0].value).toBe(98_700n)
    expect(cancelPsbt.txInputs.map((input) => input.index)).toEqual([0, 1])
    expect(cancelPsbt.txInputs.map((input) => input.sequence)).toEqual([
      0xfffffffd, 0xfffffffd,
    ])
  })

  it.each([
    [0n, 'Fee increase must be greater than zero'],
    [-1n, 'Fee increase must be greater than zero'],
    [99_000n, 'Insufficient funds to pay the fee increase'],
  ])('rejects a fee increase of %s', (feeIncrease, message) => {
    expect(() =>
      cancelTransaction(createPsbt(), accountAddress, feeIncrease)
    ).toThrow(message)
  })
})
