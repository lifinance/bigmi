import { describe, expect, it } from 'vitest'
import { AddressType } from '../types/address.js'
import { Network } from '../types/chain.js'
import { getAddressInfo } from './getAddressInfo.js'
import { isAddress } from './isAddress.js'

describe('getAddressInfo', () => {
  it.each([
    ['BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4', AddressType.p2wpkh],
    [
      'tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sl5k7',
      AddressType.p2wsh,
    ],
    [
      'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0',
      AddressType.p2tr,
    ],
    [
      'BC1P0XLXVLHEMJA6C4DQV22UAPCTQUPFHLXM9H8Z3K2E72Q4K9HCZ7VQZK5JJ0',
      AddressType.p2tr,
    ],
  ])('parses %s', (address, type) => {
    expect(getAddressInfo(address).type).toBe(type)
  })

  // Invalid addresses from BIP173 and BIP350, plus a v1 address with a 20-byte
  // program, which would be an anyone-can-spend output.
  it.each([
    'BC1QR508D6QEJXTDG4Y5R3ZARVARYV98GJ9P',
    'tb1z0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqglt7rf',
    'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kemeawh',
    'bc1pw5dgrnzv',
    'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7v8n0nx0muaewav253zgeav',
    'bc1gmk9yu',
    'bc1pqurswpc8qurswpc8qurswpc8qurswpc8mt7kv9',
  ])('rejects %s', (address) => {
    expect(() => getAddressInfo(address)).toThrow('Invalid address')
    expect(isAddress(address)).toBe(false)
  })

  it('keeps base58 addresses and the network check', () => {
    expect(getAddressInfo('1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2').type).toBe(
      AddressType.p2pkh
    )
    expect(
      isAddress('bcrt1qs758ursh4q9z627kt3pp5yysm78ddny6txaqgw', Network.Regtest)
    ).toBe(true)
    expect(
      isAddress('BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4', Network.Testnet)
    ).toBe(false)
  })
})
