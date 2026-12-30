// Balance projection and the DSH account read, run against `lib/balance.js`.
// Wallet documents are a boundary read from the account platform, so malformed
// entries must fail closed rather than render a made-up number.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatBalance, projectAccountBalance, readAccountBalance } from '../lib/balance.js'

const client = {
  version: '0.4.0-rc.1',
  locale: 'zh-CN',
  timezoneOffsetSeconds: 28800,
}

test('ordinary wallets become topped-up balance and promotional wallets become granted', () => {
  assert.deepEqual(projectAccountBalance({
    status: 'ready',
    value: [{ currency: 'CNY', balance: '40.00' }],
    bonusWallets: [{ currency: 'CNY', balance: '2.5000' }],
  }, 1234), {
    currency: 'CNY',
    total: '42.5',
    granted: '2.5',
    toppedUp: '40',
    available: true,
    fetchedAt: 1234,
  })
})

test('the first currency holding money is shown and other currencies are not mixed in', () => {
  const payload = projectAccountBalance({
    status: 'ready',
    value: [
      { currency: 'USD', balance: '0.00' },
      { currency: 'CNY', balance: '10' },
    ],
    bonusWallets: [
      { currency: 'USD', balance: '1.00' },
      { currency: 'CNY', balance: '0.2' },
    ],
  }, 0)
  assert.equal(payload?.currency, 'CNY')
  assert.equal(payload?.toppedUp, '10')
  assert.equal(payload?.granted, '0.2')
  assert.equal(payload?.total, '10.2')
})

test('wallet sums are exact decimals, including exponent forms', () => {
  assert.equal(projectAccountBalance({
    status: 'ready',
    value: [{ currency: 'CNY', balance: '0.1' }],
    bonusWallets: [{ currency: 'CNY', balance: '0.2' }],
  }, 0)?.total, '0.3')
  assert.equal(projectAccountBalance({
    status: 'ready',
    value: [{ currency: 'CNY', balance: '1e2' }],
    bonusWallets: [{ currency: 'CNY', balance: '2.5e-1' }],
  }, 0)?.total, '100.25')
})

test('an account with no money stays a zero payload marked unavailable', () => {
  assert.deepEqual(projectAccountBalance({
    status: 'ready',
    value: [{ currency: 'CNY', balance: '0E-16' }],
    bonusWallets: [],
  }, 5), {
    currency: 'CNY',
    total: '0',
    granted: '0',
    toppedUp: '0',
    available: false,
    fetchedAt: 5,
  })
  assert.ok(projectAccountBalance({ status: 'ready', value: [], bonusWallets: [] }, 0))
})

test('malformed wallet collections never become a balance', () => {
  const ready = { status: 'ready', value: [], bonusWallets: [] }
  for (const value of [
    { ...ready, value: null },
    { ...ready, value: 'CNY' },
    { ...ready, value: [null] },
    { ...ready, value: [42] },
    { ...ready, value: [{ currency: 'EUR', balance: '1' }] },
    { ...ready, value: [{ currency: 'CNY', balance: 1 }] },
    { ...ready, bonusWallets: [{ currency: 'CNY', balance: 'abc' }] },
  ]) {
    assert.equal(projectAccountBalance(value, 0), undefined, JSON.stringify(value))
  }
})

test('display formatting rounds down to two places and marks sub-cent balances', () => {
  assert.equal(formatBalance('0'), '0.00')
  assert.equal(formatBalance('9.3203098000000000'), '9.32')
  assert.equal(formatBalance('42.5'), '42.50')
  assert.equal(formatBalance('1234.5678'), '1,234.56')
  assert.equal(formatBalance('1000'), '1,000.00')
  assert.equal(formatBalance('0.01'), '0.01')
  assert.equal(formatBalance('0.0099'), '<0.01')
  assert.equal(formatBalance('1e-7'), '<0.01')
  assert.equal(formatBalance('-0.001'), '-0.01')
  assert.equal(formatBalance('not-a-decimal'), 'not-a-decimal')
})

test('a ready account read carries the client identity and a safe usage link', async () => {
  const calls = []
  const account = {
    getBalance: async (meta) => {
      calls.push(meta)
      return {
        status: 'ready',
        value: [{ currency: 'CNY', balance: '9.3203098' }],
        bonusWallets: [],
      }
    },
    getState: async () => ({ links: { usageUrl: 'https://platform.deepseek.com/usage' } }),
  }
  const outcome = await readAccountBalance(account, client, 77)
  assert.deepEqual(calls, [client])
  assert.deepEqual(outcome, {
    currency: 'CNY',
    total: '9.3203098',
    granted: '0',
    toppedUp: '9.3203098',
    available: true,
    fetchedAt: 77,
    usageUrl: 'https://platform.deepseek.com/usage',
  })
})

test('a missing or unsafe usage link is omitted without hiding the balance', async () => {
  const ready = {
    status: 'ready',
    value: [{ currency: 'CNY', balance: '1' }],
    bonusWallets: [],
  }
  for (const getState of [
    async () => ({ links: { usageUrl: 'javascript:alert(1)' } }),
    async () => ({ links: {} }),
    async () => { throw new Error('state unavailable') },
  ]) {
    const outcome = await readAccountBalance({ getBalance: async () => ready, getState }, client, 0)
    assert.equal(outcome.available, true)
    assert.equal('usageUrl' in outcome, false)
  }
})

test('signed-out, failed, malformed, and throwing account reads map to stable codes', async () => {
  const stub = (getBalance) => ({ getBalance, getState: async () => ({ links: {} }) })
  assert.deepEqual(await readAccountBalance(stub(async () => null), client), { error: 'account-signed-out' })
  assert.deepEqual(await readAccountBalance(stub(async () => ({ status: 'failed' })), client), { error: 'upstream-failed' })
  assert.deepEqual(
    await readAccountBalance(stub(async () => ({ status: 'ready', value: null, bonusWallets: [] })), client),
    { error: 'malformed-response' },
  )
  assert.deepEqual(
    await readAccountBalance(stub(async () => { throw new Error('offline') }), client),
    { error: 'request-failed', detail: 'offline' },
  )
})
