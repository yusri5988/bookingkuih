import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppLayout } from '../../components/AppLayout'
import {
  FULFILLMENT_LABELS,
  ORDER_PAYMENT_KIND_LABELS,
  ORDER_PAYMENT_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  api,
  buildInstallmentSchedule,
  effectiveInstallmentPercentages,
  formatRM,
  rmInputValue,
  senFromRMInput,
  whatsappDigits,
  type OrderPaymentStatus,
  type OrderResource,
  type ShopResource,
} from '../../lib/api'
import {
  EmptyState,
  ErrorBox,
  LoadingState,
  OrderBadge,
  PageHeader,
  PaymentBadge,
  RoleGuard,
  SuccessBox,
  errorText,
} from './shared'

type PaymentFilter = 'pending' | 'unpaid' | 'deposit' | 'paid' | 'all'

const RECEIPT_BADGE: Record<OrderPaymentStatus, string> = {
  pending_review: 'bk-badge-purple',
  approved: 'apple-badge-green',
  rejected: 'bk-badge-red',
}

function formatDateTimeDMY(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(date)
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${get('day')}-${get('month')}-${get('year')}, ${get('hour')}:${get('minute')} ${get('dayPeriod').toUpperCase()}`
}

function hasPendingReceipt(order: OrderResource): boolean {
  return order.payments.some((payment) => payment.status === 'pending_review')
    || order.paymentStatus === 'pending_review'
}

function PaymentsContent() {
  const [orders, setOrders] = useState<OrderResource[]>([])
  const [totalOrders, setTotalOrders] = useState(0)
  const [shop, setShop] = useState<ShopResource | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [filter, setFilter] = useState<PaymentFilter>('all')
  const initializedFilterRef = useRef(false)
  const [search, setSearch] = useState('')

  const [reviewingKey, setReviewingKey] = useState<string | null>(null)
  const [rejectingKey, setRejectingKey] = useState<string | null>(null)
  const [rejectionReason, setRejectionReason] = useState('')

  const [recordingOrderId, setRecordingOrderId] = useState<number | null>(null)
  const [recordMode, setRecordMode] = useState<'full' | 'deposit'>('full')
  const [recordAmountRm, setRecordAmountRm] = useState('')
  const [savingOrderId, setSavingOrderId] = useState<number | null>(null)

  const loadAll = useCallback(async () => {
    const perPage = 100
    const maxPages = 10
    const [firstPage, shopData] = await Promise.all([
      api.listOrders({ page: 1, perPage }),
      api.getShop(),
    ])
    const rows = [...firstPage.data]
    const total = firstPage.meta.total
    const pageCount = Math.min(maxPages, Math.ceil(total / perPage))
    if (pageCount > 1) {
      const rest = await Promise.all(
        Array.from({ length: pageCount - 1 }, (_, index) =>
          api.listOrders({ page: index + 2, perPage }),
        ),
      )
      for (const result of rest) rows.push(...result.data)
    }
    setOrders(rows)
    setTotalOrders(total)
    setShop(shopData)
    if (!initializedFilterRef.current) {
      setFilter(rows.some(hasPendingReceipt) ? 'pending' : 'all')
      initializedFilterRef.current = true
    }
  }, [])

  useEffect(() => {
    setLoading(true)
    loadAll()
      .catch((err: unknown) => setError(errorText(err)))
      .finally(() => setLoading(false))
  }, [loadAll])

  function replaceOrder(updated: OrderResource) {
    setOrders((prev) => prev.map((row) => (row.id === updated.id ? updated : row)))
  }

  async function handleReview(order: OrderResource, paymentId: number, status: 'approved' | 'rejected') {
    const key = `${order.id}:${paymentId}`
    setError('')
    setSuccess('')

    if (status === 'rejected' && rejectingKey !== key) {
      setRejectingKey(key)
      setRejectionReason('')
      return
    }
    if (status === 'rejected' && !rejectionReason.trim()) {
      setError('Sila nyatakan sebab resit ditolak.')
      return
    }

    setReviewingKey(key)
    try {
      const updated = await api.reviewOrderPayment(order.id, paymentId, {
        status,
        rejectionReason: status === 'rejected' ? rejectionReason.trim() : null,
      })
      replaceOrder(updated)
      setRejectingKey(null)
      setRejectionReason('')
      setSuccess(
        status === 'approved'
          ? `Resit bayaran untuk ${updated.orderNumber} diluluskan.`
          : `Resit bayaran untuk ${updated.orderNumber} ditolak.`,
      )
    } catch (err) {
      setError(errorText(err))
    } finally {
      setReviewingKey(null)
    }
  }

  function openRecordPayment(order: OrderResource) {
    setError('')
    setSuccess('')
    if (recordingOrderId === order.id) {
      setRecordingOrderId(null)
      return
    }
    setRecordingOrderId(order.id)
    setRecordMode('full')
    setRecordAmountRm(rmInputValue(order.totalSen))
  }

  async function saveManualPayment(order: OrderResource) {
    setError('')
    setSuccess('')

    const amountSen = recordMode === 'full' ? order.totalSen : senFromRMInput(recordAmountRm)
    if (amountSen === null || amountSen <= 0) {
      setError('Sila masukkan jumlah bayaran yang sah.')
      return
    }
    if (recordMode === 'deposit' && amountSen >= order.totalSen) {
      setError('Jumlah deposit mesti kurang daripada jumlah keseluruhan. Pilih Bayaran penuh jika sudah lunas.')
      return
    }

    setSavingOrderId(order.id)
    try {
      const updated = await api.updateOrder(order.id, {
        paymentStatus: recordMode === 'full' ? 'fully_paid' : 'deposit_paid',
        amountPaidSen: amountSen,
      })
      replaceOrder(updated)
      setRecordingOrderId(null)
      setSuccess(`Bayaran untuk ${updated.orderNumber} direkodkan.`)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSavingOrderId(null)
    }
  }

  const activeOrders = useMemo(
    () => orders.filter((order) => order.orderStatus !== 'cancelled'),
    [orders],
  )

  const stats = useMemo(() => {
    let totalSalesSen = 0
    let amountPaidSen = 0
    let pendingReceipts = 0
    for (const order of activeOrders) {
      totalSalesSen += order.totalSen
      amountPaidSen += order.amountPaidSen
      pendingReceipts += order.payments.filter((payment) => payment.status === 'pending_review').length
    }
    return {
      totalSalesSen,
      amountPaidSen,
      outstandingSen: Math.max(0, totalSalesSen - amountPaidSen),
      pendingReceipts,
    }
  }, [activeOrders])

  const counts = useMemo(() => ({
    pending: orders.filter(hasPendingReceipt).length,
    unpaid: orders.filter((order) => order.paymentStatus === 'unpaid' && order.orderStatus !== 'cancelled').length,
    deposit: orders.filter((order) => order.paymentStatus === 'deposit_paid' && order.orderStatus !== 'cancelled').length,
    paid: orders.filter((order) => order.paymentStatus === 'fully_paid').length,
    all: orders.length,
  }), [orders])

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase()
    return orders.filter((order) => {
      if (filter === 'pending' && !hasPendingReceipt(order)) return false
      if (filter === 'unpaid' && !(order.paymentStatus === 'unpaid' && order.orderStatus !== 'cancelled')) return false
      if (filter === 'deposit' && !(order.paymentStatus === 'deposit_paid' && order.orderStatus !== 'cancelled')) return false
      if (filter === 'paid' && order.paymentStatus !== 'fully_paid') return false
      if (!query) return true
      return `${order.orderNumber} ${order.customerName} ${order.customerPhone}`
        .toLowerCase()
        .includes(query)
    })
  }, [filter, orders, search])

  const tabs: { id: PaymentFilter; label: string; count: number }[] = [
    { id: 'pending', label: 'Perlu semakan', count: counts.pending },
    { id: 'unpaid', label: 'Belum bayar', count: counts.unpaid },
    { id: 'deposit', label: 'Deposit', count: counts.deposit },
    { id: 'paid', label: 'Selesai', count: counts.paid },
    { id: 'all', label: 'Semua', count: counts.all },
  ]

  return (
    <div className="mk-paytrack">
      <PageHeader
        title="Bayaran & Resit"
        subtitle="Pantau kutipan bayaran, jadual ansuran dan semak resit tempahan pelanggan."
        actions={(
          <button
            type="button"
            className="apple-btn-secondary bk-btn-small"
            disabled={loading}
            onClick={() => {
              setLoading(true)
              setError('')
              loadAll()
                .catch((err: unknown) => setError(errorText(err)))
                .finally(() => setLoading(false))
            }}
          >
            Muat semula
          </button>
        )}
      />

      {error ? <ErrorBox message={error} /> : null}
      {success ? <SuccessBox message={success} /> : null}
      {totalOrders > orders.length ? (
        <p className="mk-summary-note">
          {`Memaparkan ${orders.length} daripada ${totalOrders} tempahan terkini.`}
        </p>
      ) : null}

      <div className="mk-paytrack-stats" role="region" aria-label="Ringkasan bayaran">
        <div className="bk-card mk-paytrack-stat">
          <span className="bk-metric-label">Jumlah jualan</span>
          <strong>{formatRM(stats.totalSalesSen)}</strong>
          <small>{`${activeOrders.length} tempahan aktif`}</small>
        </div>
        <div className="bk-card mk-paytrack-stat is-paid">
          <span className="bk-metric-label">Sudah diterima</span>
          <strong>{formatRM(stats.amountPaidSen)}</strong>
          <small>
            {stats.totalSalesSen > 0
              ? `${Math.round((stats.amountPaidSen / stats.totalSalesSen) * 100)}% terkumpul`
              : 'Tiada kutipan lagi'}
          </small>
        </div>
        <div className="bk-card mk-paytrack-stat is-due">
          <span className="bk-metric-label">Baki belum bayar</span>
          <strong>{formatRM(stats.outstandingSen)}</strong>
          <small>{`${counts.unpaid + counts.deposit} tempahan berbaki`}</small>
        </div>
        <div className={`bk-card mk-paytrack-stat${stats.pendingReceipts > 0 ? ' is-pending' : ''}`}>
          <span className="bk-metric-label">Resit menunggu semakan</span>
          <strong>{stats.pendingReceipts}</strong>
          <small>{stats.pendingReceipts > 0 ? 'Perlu tindakan anda' : 'Semua telah disemak'}</small>
        </div>
      </div>

      <div className="mk-filters">
        <input
          className="apple-input"
          type="search"
          aria-label="Cari pembayaran tempahan"
          placeholder="Cari nama, telefon atau no. tempahan"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="mk-orders-toolbar">
        <div className="mk-tabs mk-paytrack-tabs" role="tablist" aria-label="Tapisan status bayaran">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              className={`mk-tab${filter === tab.id ? ' is-active' : ''}`}
              onClick={() => setFilter(tab.id)}
            >
              {tab.label} <span>{tab.count}</span>
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <LoadingState />
      ) : filteredOrders.length === 0 ? (
        <EmptyState
          text={
            search
              ? 'Tiada rekod bayaran sepadan dengan carian anda.'
              : filter === 'pending'
                ? 'Tiada resit yang sedang menunggu semakan.'
                : 'Tiada rekod bayaran dalam kategori ini.'
          }
        />
      ) : (
        <div className="mk-paytrack-list" role="tabpanel">
          {filteredOrders.map((order) => {
            const balanceSen = Math.max(0, order.totalSen - order.amountPaidSen)
            const paidPct = order.totalSen > 0
              ? Math.min(100, Math.round((order.amountPaidSen / order.totalSen) * 100))
              : 0
            const isPreorder = order.items.some((item) => item.saleType === 'preorder')
            const schedule = effectiveInstallmentPercentages(isPreorder, shop?.paymentInstallments)
            const installmentSteps = schedule.length > 1
              ? buildInstallmentSchedule(order.totalSen, order.amountPaidSen, schedule)
              : []
            const hasLedger = order.payments.length > 0
            const canRecordManual = !hasLedger
              && balanceSen > 0
              && order.paymentStatus !== 'refunded'
              && order.orderStatus !== 'cancelled'
            const isRecording = recordingOrderId === order.id
            const waText = balanceSen > 0
              ? `Assalamualaikum ${order.customerName}, mengenai bayaran tempahan ${order.orderNumber} (baki ${formatRM(balanceSen)}) di ${shop?.name ?? 'BookingKuih'}...`
              : `Assalamualaikum ${order.customerName}, terima kasih atas bayaran penuh tempahan ${order.orderNumber} di ${shop?.name ?? 'BookingKuih'}.`

            return (
              <article className="bk-card mk-paytrack-card" key={order.id}>
                <header className="mk-paytrack-head">
                  <div className="mk-paytrack-id">
                    <div className="mk-paytrack-title-row">
                      <h2>{order.orderNumber}</h2>
                      <PaymentBadge status={order.paymentStatus} />
                      <OrderBadge status={order.orderStatus} />
                    </div>
                    <p>
                      <strong>{order.customerName}</strong>
                      {` · ${order.customerPhone} · ${formatDateTimeDMY(order.createdAt)}`}
                    </p>
                    <small>
                      {`${PAYMENT_METHOD_LABELS[order.paymentMethod]} · ${FULFILLMENT_LABELS[order.fulfillmentMethod]}`}
                    </small>
                  </div>

                  <div className="mk-paytrack-actions">
                    <a
                      className="mk-btn-whatsapp bk-btn-small"
                      href={`https://wa.me/${whatsappDigits(order.customerPhone)}?text=${encodeURIComponent(waText)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      WhatsApp
                    </a>
                    {canRecordManual ? (
                      <button
                        type="button"
                        className="apple-btn-secondary bk-btn-small"
                        onClick={() => openRecordPayment(order)}
                      >
                        {isRecording ? 'Tutup' : 'Rekod bayaran'}
                      </button>
                    ) : null}
                  </div>
                </header>

                <div className="mk-paytrack-progress-wrap">
                  <div className="mk-paytrack-money">
                    <span>
                      {'Dibayar '}
                      <strong>{formatRM(order.amountPaidSen)}</strong>
                      {` / ${formatRM(order.totalSen)}`}
                    </span>
                    <strong className={balanceSen > 0 ? 'is-due' : 'is-paid'}>
                      {balanceSen > 0 ? `Baki ${formatRM(balanceSen)}` : 'Lunas'}
                    </strong>
                  </div>
                  <div className="mk-paytrack-bar" aria-label={`Bayaran ${paidPct}%`}>
                    <span style={{ width: `${paidPct}%` }} />
                  </div>
                </div>

                {installmentSteps.length > 1 ? (
                  <div className="mk-paytrack-steps">
                    {installmentSteps.map((step) => (
                      <div className={`mk-paytrack-step${step.isPaid ? ' is-paid' : ''}`} key={step.number}>
                        <span>{`B${step.number} · ${step.percent}%${step.isPaid ? ' ✓' : ''}`}</span>
                        <strong>{formatRM(step.amountSen)}</strong>
                      </div>
                    ))}
                  </div>
                ) : null}

                {isRecording ? (
                  <div className="mk-paytrack-manual">
                    <div className="mk-paytrack-manual-modes">
                      <label>
                        <input
                          type="radio"
                          name={`record-mode-${order.id}`}
                          checked={recordMode === 'full'}
                          onChange={() => {
                            setRecordMode('full')
                            setRecordAmountRm(rmInputValue(order.totalSen))
                          }}
                        />
                        <span>{`Bayaran penuh (${formatRM(order.totalSen)})`}</span>
                      </label>
                      <label>
                        <input
                          type="radio"
                          name={`record-mode-${order.id}`}
                          checked={recordMode === 'deposit'}
                          onChange={() => {
                            setRecordMode('deposit')
                            setRecordAmountRm(rmInputValue(order.amountPaidSen > 0 ? order.amountPaidSen : Math.round(order.totalSen / 2)))
                          }}
                        />
                        <span>Deposit / separa</span>
                      </label>
                    </div>
                    {recordMode === 'deposit' ? (
                      <div className="mk-input-addon" style={{ maxWidth: 220 }}>
                        <span>RM</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          className="apple-input"
                          aria-label="Jumlah deposit (RM)"
                          value={recordAmountRm}
                          onChange={(e) => setRecordAmountRm(e.target.value)}
                        />
                      </div>
                    ) : null}
                    <div className="bk-actions">
                      <button
                        type="button"
                        className="apple-btn-primary bk-btn-small"
                        disabled={savingOrderId === order.id}
                        onClick={() => void saveManualPayment(order)}
                      >
                        {savingOrderId === order.id ? 'Menyimpan…' : 'Simpan bayaran'}
                      </button>
                      <button
                        type="button"
                        className="apple-btn-secondary bk-btn-small"
                        disabled={savingOrderId === order.id}
                        onClick={() => setRecordingOrderId(null)}
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                ) : null}

                {order.payments.length > 0 ? (
                  <div className="mk-paytrack-receipts">
                    {order.payments.map((payment) => {
                      const key = `${order.id}:${payment.id}`
                      const isPending = payment.status === 'pending_review'
                      const isRejecting = rejectingKey === key
                      const isBusy = reviewingKey === key

                      return (
                        <div className="mk-paytrack-receipt" key={payment.id}>
                          <div className="mk-paytrack-receipt-main">
                            <div className="mk-paytrack-receipt-head">
                              <strong>{ORDER_PAYMENT_KIND_LABELS[payment.kind]}</strong>
                              <span className="mk-paytrack-receipt-amt">{formatRM(payment.amountSen)}</span>
                              <span className={`apple-badge ${RECEIPT_BADGE[payment.status]}`}>
                                {ORDER_PAYMENT_STATUS_LABELS[payment.status]}
                              </span>
                            </div>
                            <small>
                              {`Dihantar ${formatDateTimeDMY(payment.createdAt)}`}
                              {payment.reviewedAt ? ` · Disemak ${formatDateTimeDMY(payment.reviewedAt)}` : ''}
                            </small>
                            {payment.status === 'rejected' && payment.rejectionReason ? (
                              <p className="mk-paytrack-reject-reason">{`Sebab ditolak: ${payment.rejectionReason}`}</p>
                            ) : null}
                          </div>

                          <div className="mk-paytrack-receipt-actions">
                            <a
                              className="apple-btn-secondary bk-btn-small"
                              href={payment.proofUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Lihat resit ↗
                            </a>
                            {isPending ? (
                              <>
                                <button
                                  type="button"
                                  className="apple-btn-primary bk-btn-small"
                                  disabled={isBusy}
                                  onClick={() => void handleReview(order, payment.id, 'approved')}
                                >
                                  {isBusy && !isRejecting ? 'Meluluskan…' : 'Luluskan'}
                                </button>
                                <button
                                  type="button"
                                  className="apple-btn-danger bk-btn-small"
                                  disabled={isBusy}
                                  onClick={() => void handleReview(order, payment.id, 'rejected')}
                                >
                                  {isRejecting ? 'Sahkan tolak' : 'Tolak'}
                                </button>
                              </>
                            ) : null}
                          </div>

                          {isPending && isRejecting ? (
                            <div className="mk-paytrack-reject-box">
                              <input
                                type="text"
                                className="apple-input"
                                placeholder="Nyatakan sebab resit ditolak (contoh: jumlah tidak tepat / gambar kabur)"
                                value={rejectionReason}
                                onChange={(e) => setRejectionReason(e.target.value)}
                              />
                              <button
                                type="button"
                                className="apple-btn-secondary bk-btn-small"
                                disabled={isBusy}
                                onClick={() => {
                                  setRejectingKey(null)
                                  setRejectionReason('')
                                }}
                              >
                                Batal
                              </button>
                            </div>
                          ) : null}
                        </div>
                      )
                    })}
                  </div>
                ) : order.paymentProofUrl ? (
                  <div className="mk-paytrack-legacy">
                    <a href={order.paymentProofUrl} target="_blank" rel="noreferrer">
                      Lihat bukti bayaran semasa ↗
                    </a>
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default function MerchantPayments() {
  return (
    <AppLayout>
      {({ user }) => (
        <RoleGuard user={user} role="merchant">
          <PaymentsContent />
        </RoleGuard>
      )}
    </AppLayout>
  )
}
