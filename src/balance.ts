/** Balance payloads exchanged between the Host route and the browser half. */

/** Successful balance response. */
export interface BalancePayload {
  /** ISO currency code reported by the provider. */
  currency: string
  /** Total remaining balance, as an exact decimal string. */
  total: string
  /** Granted (promotional) part of the balance. */
  granted: string
  /** Topped-up part of the balance. */
  toppedUp: string
  /** Whether the account currently holds a positive balance in this currency. */
  available: boolean
  /** Epoch milliseconds of the upstream read. */
  fetchedAt: number
  /** DSH account usage page, when the account service supplies one. */
  usageUrl?: string
}

/**
 * Failed balance response. `error` is a stable code; the browser half owns the
 * copy, so the Host never sends display text.
 */
export interface BalanceFailure {
  /** Failure code: `disabled`, `account-unavailable`, `account-signed-out`, `upstream-failed`, `malformed-response`, or `request-failed`. */
  error: string
  /** Diagnostic text from a thrown transport error. */
  detail?: string
}

/**
 * Discriminate one route response.
 * @param value - parsed JSON body.
 * @returns whether the body is a failure payload.
 */
export function isBalanceFailure(value: BalancePayload | BalanceFailure): value is BalanceFailure {
  return 'error' in value
}

/** Identity of the requesting UI, forwarded to the DSH account service. */
export interface AccountClientMetadata {
  /** DSH client version. */
  version: string
  /** Active UI language. */
  locale: string
  /** Offset from UTC in seconds, positive east of Greenwich. */
  timezoneOffsetSeconds: number
}

/** One wallet as the DSH account service reports it. */
export interface AccountWallet {
  readonly currency: 'CNY' | 'USD'
  readonly balance: string
}

/** Ready balance details from the DSH account service. */
export interface AccountBalance {
  readonly status: 'ready'
  /** Ordinary (topped-up) wallets. */
  readonly value: readonly AccountWallet[]
  /** Promotional (granted) wallets. */
  readonly bonusWallets: readonly AccountWallet[]
}

/** The subset of DSH's `deepseekAccount` service this plugin reads. */
export interface DeepSeekAccountService {
  getBalance(client: AccountClientMetadata): Promise<AccountBalance | { status: 'failed' } | null>
  getState(): Promise<{ readonly links?: { readonly usageUrl?: unknown } }>
}

interface DecimalValue {
  coefficient: bigint
  scale: number
}

const DECIMAL = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/

/**
 * Parse one exact decimal string, including the exponent forms the platform
 * schema permits. Huge exponents are rejected so a bad response cannot force
 * an unbounded allocation while rescaling.
 */
function parseDecimal(text: string): DecimalValue | undefined {
  const match = DECIMAL.exec(text)
  if (match === null) return undefined
  const exponent = Number(match[5] ?? '0')
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 1000) return undefined
  const whole = match[2] ?? '0'
  const fraction = match[3] ?? match[4] ?? ''
  const digits = `${whole}${fraction}`.replace(/^0+(?=\d)/, '')
  const sign = match[1] === '-' ? -1n : 1n
  let coefficient = BigInt(digits === '' ? '0' : digits) * sign
  let scale = fraction.length - exponent
  if (scale < 0) {
    coefficient *= 10n ** BigInt(-scale)
    scale = 0
  }
  while (scale > 0 && coefficient % 10n === 0n) {
    coefficient /= 10n
    scale -= 1
  }
  return { coefficient, scale }
}

/** Add two exact decimals without floating-point rounding. */
function addDecimal(left: DecimalValue, right: DecimalValue): DecimalValue {
  const scale = Math.max(left.scale, right.scale)
  const coefficient = left.coefficient * 10n ** BigInt(scale - left.scale)
    + right.coefficient * 10n ** BigInt(scale - right.scale)
  let normalized = coefficient
  let normalizedScale = scale
  while (normalizedScale > 0 && normalized % 10n === 0n) {
    normalized /= 10n
    normalizedScale -= 1
  }
  return { coefficient: normalized, scale: normalizedScale }
}

/** Render an exact decimal without unnecessary trailing fractional zeros. */
function formatDecimal(value: DecimalValue): string {
  if (value.coefficient === 0n) return '0'
  const negative = value.coefficient < 0n
  const digits = (negative ? -value.coefficient : value.coefficient).toString()
  if (value.scale === 0) return `${negative ? '-' : ''}${digits}`
  const padded = digits.padStart(value.scale + 1, '0')
  const whole = padded.slice(0, -value.scale)
  const fraction = padded.slice(-value.scale)
  return `${negative ? '-' : ''}${whole}.${fraction}`.replace(/\.?0+$/, '')
}

interface WalletAmount {
  currency: AccountWallet['currency']
  amount: DecimalValue
}

function readWallets(wallets: unknown): WalletAmount[] | undefined {
  if (!Array.isArray(wallets)) return undefined
  const out: WalletAmount[] = []
  for (const wallet of wallets as unknown[]) {
    if (typeof wallet !== 'object' || wallet === null) return undefined
    const { currency, balance } = wallet as { currency?: unknown; balance?: unknown }
    if (currency !== 'CNY' && currency !== 'USD') return undefined
    if (typeof balance !== 'string') return undefined
    const amount = parseDecimal(balance)
    if (amount === undefined) return undefined
    out.push({ currency, amount })
  }
  return out
}

/**
 * Project the DSH account service's wallet lists onto the single-currency
 * payload the readout renders. Ordinary wallets make up the topped-up balance,
 * promotional wallets the granted balance; the total is their exact sum.
 * @param balance - ready balance details from `deepseekAccount.getBalance`.
 * @param fetchedAt - epoch milliseconds of the read.
 * @returns the payload, or undefined when a wallet entry is malformed.
 */
export function projectAccountBalance(balance: AccountBalance, fetchedAt: number): BalancePayload | undefined {
  const ordinary = readWallets(balance.value)
  const bonus = readWallets(balance.bonusWallets)
  if (ordinary === undefined || bonus === undefined) return undefined

  const all = [...ordinary, ...bonus]
  const chosen = all.find(wallet => wallet.amount.coefficient > 0n)?.currency
    ?? ordinary[0]?.currency
    ?? bonus[0]?.currency
    ?? 'CNY'

  let toppedUp: DecimalValue = { coefficient: 0n, scale: 0 }
  let granted: DecimalValue = { coefficient: 0n, scale: 0 }
  for (const wallet of ordinary) {
    if (wallet.currency === chosen) toppedUp = addDecimal(toppedUp, wallet.amount)
  }
  for (const wallet of bonus) {
    if (wallet.currency === chosen) granted = addDecimal(granted, wallet.amount)
  }
  const total = addDecimal(toppedUp, granted)
  return {
    currency: chosen,
    total: formatDecimal(total),
    granted: formatDecimal(granted),
    toppedUp: formatDecimal(toppedUp),
    available: total.coefficient > 0n,
    fetchedAt,
  }
}

/**
 * Format one exact decimal for display the same way DSH's own balance view
 * does: two fractional digits, rounded down in magnitude, with `<0.01` for a
 * positive amount too small to show.
 * @param amount - exact decimal string from the balance payload.
 * @returns display text, or the input unchanged when it is not a decimal.
 */
export function formatBalance(amount: string): string {
  const value = parseDecimal(amount)
  if (value === undefined) return amount
  if (value.coefficient === 0n) return '0.00'
  const negative = value.coefficient < 0n
  const magnitude = negative ? -value.coefficient : value.coefficient
  const cents = value.scale <= 2
    ? magnitude * 10n ** BigInt(2 - value.scale)
    : magnitude / 10n ** BigInt(value.scale - 2)
  if (cents === 0n) return negative ? '-0.01' : '<0.01'
  const whole = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const fraction = (cents % 100n).toString().padStart(2, '0')
  return `${negative ? '-' : ''}${whole}.${fraction}`
}

function safeHttpUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : undefined
  } catch {
    return undefined
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Read and project the balance of the signed-in DSH account. A balance read
 * failure and a missing usage link stay separate: the numbered balance is
 * still useful when the optional link cannot be read.
 * @param account - DSH account service for this Host.
 * @param client - identity of the requesting UI.
 * @param now - epoch milliseconds of the read.
 * @returns the projected payload or a stable failure code.
 */
export async function readAccountBalance(
  account: DeepSeekAccountService,
  client: AccountClientMetadata,
  now: number = Date.now(),
): Promise<BalancePayload | BalanceFailure> {
  let balance: Awaited<ReturnType<DeepSeekAccountService['getBalance']>>
  try {
    balance = await account.getBalance(client)
  } catch (error) {
    return { error: 'request-failed', detail: errorMessage(error) }
  }
  if (balance === null) return { error: 'account-signed-out' }
  if (balance.status === 'failed') return { error: 'upstream-failed' }
  const payload = projectAccountBalance(balance, now)
  if (payload === undefined) return { error: 'malformed-response' }

  let usageUrl: string | undefined
  try {
    usageUrl = safeHttpUrl((await account.getState()).links?.usageUrl)
  } catch {
    // The usage link is optional; the balance is still worth showing.
  }
  return usageUrl === undefined ? payload : { ...payload, usageUrl }
}
