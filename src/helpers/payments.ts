export const MAX_PAYMENT_INSTALLMENTS = 12
export const DEFAULT_PAYMENT_INSTALLMENTS: number[] = [100]

export function isValidPaymentInstallments(value: unknown): value is number[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_PAYMENT_INSTALLMENTS) {
    return false
  }
  let sum = 0
  for (const item of value) {
    if (typeof item !== 'number' || !Number.isInteger(item) || item < 1 || item > 100) {
      return false
    }
    sum += item
  }
  return sum === 100
}

export function normalizePaymentInstallments(value: number[] | null | undefined): number[] {
  return isValidPaymentInstallments(value) ? [...value] : [...DEFAULT_PAYMENT_INSTALLMENTS]
}

export function splitInstallmentsEvenly(count: number): number[] {
  const safeCount = Math.max(1, Math.min(MAX_PAYMENT_INSTALLMENTS, Math.floor(count)))
  const base = Math.floor(100 / safeCount)
  const remainder = 100 - base * safeCount
  return Array.from({ length: safeCount }, (_, index) =>
    index === safeCount - 1 ? base + remainder : base,
  )
}

export type PaymentInstallmentStep = {
  number: number
  percent: number
  amountSen: number
  cumulativeSen: number
  isPaid: boolean
}

export type PaymentInstallmentOption = {
  amountSen: number
  label: string
  description: string
  fromStep: number
  toStep: number
  percentTotal: number
  isFullBalance: boolean
}

export function effectiveInstallmentPercentages(
  isPreorder: boolean,
  configured: number[] | null | undefined,
): number[] {
  if (!isPreorder) return [...DEFAULT_PAYMENT_INSTALLMENTS]
  return normalizePaymentInstallments(configured)
}

/**
 * Compute exact integer-sen amounts for each installment step so the sum
 * always equals `totalSen` (the final step absorbs any rounding remainder).
 */
export function buildInstallmentSchedule(
  totalSen: number,
  amountPaidSen: number,
  percentages: number[] | null | undefined,
): PaymentInstallmentStep[] {
  const safeTotal = Math.max(0, Math.round(totalSen))
  const safePaid = Math.max(0, Math.round(amountPaidSen))
  const normalized = normalizePaymentInstallments(percentages)

  let assigned = 0
  return normalized.map((percent, index) => {
    const isLast = index === normalized.length - 1
    const amountSen = isLast
      ? Math.max(0, safeTotal - assigned)
      : Math.min(safeTotal - assigned, Math.round((safeTotal * percent) / 100))
    assigned += amountSen
    return {
      number: index + 1,
      percent,
      amountSen,
      cumulativeSen: assigned,
      isPaid: safePaid >= assigned,
    }
  })
}

/**
 * Compute the allowed next-payment options for a customer.
 * Each option corresponds to paying through a remaining installment milestone
 * (so paying the exact next installment OR settling multiple/all remaining
 * installments at once is allowed; arbitrary amounts are rejected).
 */
export function buildPaymentOptions(
  totalSen: number,
  amountPaidSen: number,
  percentages: number[] | null | undefined,
): PaymentInstallmentOption[] {
  const safeTotal = Math.max(0, Math.round(totalSen))
  const safePaid = Math.max(0, Math.round(amountPaidSen))
  const outstandingSen = Math.max(0, safeTotal - safePaid)
  if (outstandingSen <= 0) return []

  const steps = buildInstallmentSchedule(safeTotal, safePaid, percentages)
  const firstUnpaidIndex = steps.findIndex((step) => step.cumulativeSen > safePaid)
  if (firstUnpaidIndex === -1) return []

  const seenAmounts = new Set<number>()
  const options: PaymentInstallmentOption[] = []

  for (let i = firstUnpaidIndex; i < steps.length; i++) {
    const step = steps[i]!
    const amountSen = step.cumulativeSen - safePaid
    if (amountSen <= 0 || seenAmounts.has(amountSen)) continue
    seenAmounts.add(amountSen)

    const isFullBalance = amountSen === outstandingSen
    const fromStep = steps[firstUnpaidIndex]!.number
    const toStep = step.number
    const percentTotal = steps
      .slice(firstUnpaidIndex, i + 1)
      .reduce((sum, entry) => sum + entry.percent, 0)

    let label: string
    let description: string
    if (steps.length === 1) {
      label = 'Bayaran penuh (100%)'
      description = 'Bayar jumlah keseluruhan tempahan sekali gus.'
    } else if (isFullBalance && safePaid === 0) {
      label = 'Bayar penuh (100%)'
      description = 'Selesaikan keseluruhan tempahan terus.'
    } else if (isFullBalance) {
      label = `Bayar baki penuh (${percentTotal}%)`
      description = fromStep === toStep
        ? `Bayaran terakhir (Bayaran ${toStep}).`
        : `Langsaikan Bayaran ${fromStep} hingga ${toStep}.`
    } else if (fromStep === toStep) {
      label = `Bayaran ${toStep} (${percentTotal}%)`
      description = toStep === 1
        ? `Deposit mengikut jadual kedai.`
        : `Ansuran seterusnya mengikut jadual kedai.`
    } else {
      label = `Bayaran ${fromStep}–${toStep} (${percentTotal}%)`
      description = `Gabungkan ${toStep - fromStep + 1} bayaran sekaligus.`
    }

    options.push({
      amountSen,
      label,
      description,
      fromStep,
      toStep,
      percentTotal,
      isFullBalance,
    })
  }

  return options
}
