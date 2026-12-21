import { address, Psbt } from 'bitcoinjs-lib'
import { describe, expect, it } from 'vitest'
import { modifyFee } from './modifyFee.js'

const accountAddress = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'
const recipientAddress = '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2'

// One 100_000 sats input; the outputs leave a fee of 1_000 sats.
function createPsbt(outputs: { address: string; value: bigint }[]): Psbt {
  const psbt = new Psbt()
  psbt.addInput({
    hash: new Uint8Array(32).fill(1),
    index: 0,
    witnessUtxo: {
      script: address.toOutputScript(accountAddress),
      value: 100_000n,
    },
  })
  for (const output of outputs) {
    psbt.addOutput(output)
  }
  return psbt
}

function getFee(psbt: Psbt): bigint {
  const outputTotal = psbt.txOutputs.reduce(
    (total, output) => total + output.value,
    0n
  )
  return 100_000n - outputTotal
}

describe('modifyFee', () => {
  it('takes the fee increase once, from the largest output to the account', () => {
    const psbt = createPsbt([
      { address: accountAddress, value: 40_000n },
      { address: recipientAddress, value: 30_000n },
      { address: accountAddress, value: 29_000n },
    ])
    const newPsbt = modifyFee(psbt, 500n, accountAddress)

    expect(getFee(psbt)).toBe(1_000n)
    expect(getFee(newPsbt)).toBe(1_500n)
    expect(newPsbt.txOutputs.map((output) => output.value)).toEqual([
      39_500n,
      30_000n,
      29_000n,
    ])
    expect(newPsbt.txInputs[0].sequence).toBe(0xfffffffd)
  })

  it('throws when no output goes to the account', () => {
    const psbt = createPsbt([{ address: recipientAddress, value: 99_000n }])
    expect(() => modifyFee(psbt, 500n, accountAddress)).toThrow(
      'No output to the account address to take the fee from.'
    )
  })

  it('throws when the account output cannot pay the increase', () => {
    const psbt = createPsbt([
      { address: recipientAddress, value: 98_600n },
      { address: accountAddress, value: 400n },
    ])
    expect(() => modifyFee(psbt, 500n, accountAddress)).toThrow(
      'Insufficient funds to adjust the fee by the specified amount.'
    )
  })
})
