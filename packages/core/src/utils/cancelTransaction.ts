import { address, Psbt } from 'bitcoinjs-lib'

interface InputData {
  hash: Uint8Array
  index: number
  nonWitnessUtxo?: Uint8Array
  witnessUtxo?: {
    script: Uint8Array
    value: bigint
  }
  redeemScript?: Uint8Array
  witnessScript?: Uint8Array
}

/**
 * Builds a replacement that sends every input back to `accountAddress`.
 * `feeIncrease` (in sats) is taken from that output: BIP125 only accepts the
 * replacement if it pays more than the original, by at least the minimum relay
 * fee for its own size.
 */
export function cancelTransaction(
  psbt: Psbt,
  accountAddress: string,
  feeIncrease: bigint
): Psbt {
  if (feeIncrease <= BigInt(0)) {
    throw new Error('Fee increase must be greater than zero')
  }

  const newPsbt = new Psbt()
  const inputs = psbt.data.inputs
  const txInputs = psbt.txInputs

  // Add inputs to the new PSBT
  for (let i = 0; i < inputs.length; i++) {
    const input = inputs[i]
    const txInput = txInputs[i]
    const inputData: InputData = {
      hash: txInput.hash,
      index: txInput.index,
    }

    // Include UTXO information
    if (input.nonWitnessUtxo) {
      inputData.nonWitnessUtxo = input.nonWitnessUtxo
    } else if (input.witnessUtxo) {
      inputData.witnessUtxo = input.witnessUtxo
    } else {
      throw new Error('Input UTXO information is missing')
    }

    // Include scripts if necessary
    if (input.redeemScript) {
      inputData.redeemScript = input.redeemScript
    }
    if (input.witnessScript) {
      inputData.witnessScript = input.witnessScript
    }

    newPsbt.addInput(inputData)
  }

  // Compute total output amount from the original transaction
  const outputs = psbt.txOutputs
  let totalOutputValue = BigInt(0)

  for (const output of outputs) {
    totalOutputValue += output.value
  }

  if (totalOutputValue <= BigInt(0)) {
    throw new Error('Total output value must be greater than zero')
  }

  const returnValue = totalOutputValue - feeIncrease
  if (returnValue <= BigInt(0)) {
    throw new Error('Insufficient funds to pay the fee increase')
  }

  // Create the output to send funds back to sender's address
  const outputScript = address.toOutputScript(accountAddress)
  newPsbt.addOutput({
    script: outputScript,
    value: returnValue,
  })

  // Modify the input sequence number to enable RBF
  newPsbt.txInputs.forEach((_, index) => {
    // Set sequence number to less than 0xfffffffe, e.g., 0xfffffffd
    newPsbt.setInputSequence(index, 0xfffffffd)
  })

  return newPsbt
}
