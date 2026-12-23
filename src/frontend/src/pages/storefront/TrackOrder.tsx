import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  ApiErrorException,
  FULFILLMENT_LABELS,
  ORDER_PAYMENT_KIND_LABELS,
  ORDER_PAYMENT_STATUS_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  SALE_TYPE_LABELS,
  api,
  buildInstallmentSchedule,
  buildPaymentOptions,
  effectiveInstallmentPercentages,
  formatRM,
  whatsappDigits,
  type OrderPaymentStatus,
  type OrderStatus,
  type PaymentStatus,
  type PublicOrderResource,
} from '../../lib/api'
import ketupat from '../../assets/images/ketupat.svg'
import './storefront.css'

const PAYMENT_BADGE_CLASS: Record<PaymentStatus, string> = {
  unpaid: 'is-unpaid',
  deposit_paid: 'is-deposit',
  pending_review: 'is-pending',
  fully_paid: 'is-paid',
  refunded: 'is-muted',
}

const ORDER_BADGE_CLASS: Record<OrderStatus, string> = {
  received: 'is-info',
  confirmed: 'is-info',
  preparing: 'is-deposit',
  ready_for_pickup: 'is-paid',
  out_for_delivery: 'is-deposit',
  completed: 'is-paid',
  cancelled: 'is-unpaid',
}

const RECEIPT_BADGE_CLASS: Record<OrderPaymentStatus, string> = {
  pending_review: 'is-pending',
  approved: 'is-paid',
  rejected: 'is-unpaid',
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
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('day')}-${get('month')}-${get('year')}, ${get('hour')}:${get('minute')} ${get('dayPeriod').toUpperCase()}`
}

export default function TrackOrder() {
  const { token = '' } = useParams()
  const [order, setOrder] = useState<PublicOrderResource | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [proofError, setProofError] = useState('')
  const [proofSuccess, setProofSuccess] = useState('')
  const [uploading, setUploading] = useState(false)
  const [selectedAmountSen, setSelectedAmountSen] = useState<number | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  async function load() {
    const data = await api.trackOrder(token)
    const schedule = effectiveInstallmentPercentages(
      data.items.some((item) => item.saleType === 'preorder'),
      data.paymentDetails?.paymentInstallments,
    )
    const options = buildPaymentOptions(data.totalSen, data.amountPaidSen, schedule)
    setOrder(data)
    setSelectedAmountSen(options[0]?.amountSen ?? null)
  }

  useEffect(() => {
    load()
      .catch((err: unknown) => {
        setError(
          err instanceof ApiErrorException
            ? 'Pautan tracking tidak sah atau tempahan tidak ditemui.'
            : 'Gagal memuatkan maklumat tempahan.',
        )
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  function getSelectedAmount(): number | null {
    if (!order) return null
    const isOrderPreorder = order.items.some((item) => item.saleType === 'preorder')
    const schedule = effectiveInstallmentPercentages(
      isOrderPreorder,
      order.paymentDetails?.paymentInstallments,
    )
    const options = buildPaymentOptions(order.totalSen, order.amountPaidSen, schedule)
    const chosen = options.find((option) => option.amountSen === selectedAmountSen) ?? options[0]
    if (!chosen) {
      setProofError('Tiada baki bayaran yang perlu dijelaskan.')
      return null
    }
    return chosen.amountSen
  }

  function chooseProof() {
    setProofError('')
    setProofSuccess('')
    if (getSelectedAmount() !== null) fileRef.current?.click()
  }

  async function handleProofUpload(file: File | undefined) {
    if (!file || !order) return
    const amountSen = getSelectedAmount()
    if (amountSen === null) return

    setUploading(true)
    setProofError('')
    setProofSuccess('')
    try {
      const uploaded = await api.uploadPaymentProof(file)
      const updated = await api.submitPaymentProof(token, uploaded.url, amountSen)
      const nextSchedule = effectiveInstallmentPercentages(
        updated.items.some((item) => item.saleType === 'preorder'),
        updated.paymentDetails?.paymentInstallments,
      )
      const nextOptions = buildPaymentOptions(updated.totalSen, updated.amountPaidSen, nextSchedule)
      setOrder(updated)
      setSelectedAmountSen(nextOptions[0]?.amountSen ?? null)
      setProofSuccess('Bukti bayaran diterima. Peniaga akan menyemak resit ini tidak lama lagi.')
    } catch (err) {
      setProofError(
        err instanceof ApiErrorException
          ? (Object.values(err.errors ?? {}).flat().join(' ') || err.message)
          : 'Muat naik bukti bayaran gagal.',
      )
    } finally {
      setUploading(false)
    }
  }

  const pageTitle = order ? `Status ${order.orderNumber} | BookingKuih` : 'Semak Tempahan | BookingKuih'

  if (loading) {
    return (
      <div className="bk-shop" lang="ms" aria-busy="true">
        <title>{pageTitle}</title>
        <link rel="icon" href={ketupat} type="image/svg+xml" />
        <div className="bk-shop-skel-header">
          <div className="bk-shop-container bk-shop-skel-brand">
            <div className="bk-shop-skel bk-shop-skel-logo" />
            <div className="bk-shop-skel bk-shop-skel-title" />
          </div>
        </div>
        <main className="bk-track-page">
          <div className="bk-shop-container bk-track-wrap">
            <div className="bk-shop-skel" style={{ height: 148, borderRadius: 18 }} />
            <div className="bk-track-grid">
              <div className="bk-shop-skel" style={{ height: 280, borderRadius: 18 }} />
              <div className="bk-shop-skel" style={{ height: 240, borderRadius: 18 }} />
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (error || !order) {
    return (
      <div className="bk-shop" lang="ms">
        <title>{pageTitle}</title>
        <link rel="icon" href={ketupat} type="image/svg+xml" />
        <main className="bk-shop-state">
          <img src={ketupat} width={44} height={48} alt="" />
          <p className="bk-shop-eyebrow">Pautan tidak sah</p>
          <h1 className="bk-shop-state-title">Tempahan tidak ditemui</h1>
          <p className="bk-shop-state-text">{error || 'Tempahan ini tidak wujud atau pautan sudah tamat tempoh.'}</p>
          <p className="bk-shop-state-text">Sila semak semula pautan tracking yang anda terima daripada peniaga.</p>
        </main>
      </div>
    )
  }

  const balanceSen = Math.max(0, order.totalSen - order.amountPaidSen)
  const paidPercent = order.totalSen > 0
    ? Math.min(100, Math.round((order.amountPaidSen / order.totalSen) * 100))
    : 0
  const manualMethod = order.paymentMethod === 'manual_transfer' || order.paymentMethod === 'duitnow_qr'
  const isPreorder = order.items.some((item) => item.saleType === 'preorder')
  const paymentSchedule = effectiveInstallmentPercentages(
    isPreorder,
    order.paymentDetails?.paymentInstallments,
  )
  const installmentSteps = buildInstallmentSchedule(order.totalSen, order.amountPaidSen, paymentSchedule)
  const paymentOptions = buildPaymentOptions(order.totalSen, order.amountPaidSen, paymentSchedule)
  const activeOption = paymentOptions.find((option) => option.amountSen === selectedAmountSen) ?? paymentOptions[0] ?? null
  const pendingPayment = order.payments.find((payment) => payment.status === 'pending_review')
  const canSubmitPayment = manualMethod
    && balanceSen > 0
    && order.paymentStatus !== 'refunded'
    && order.orderStatus !== 'cancelled'
    && !pendingPayment
  const paymentDetails = order.paymentDetails
  const shopName = paymentDetails?.shopName ?? 'BookingKuih'
  const hasBankDetails = Boolean(paymentDetails && (paymentDetails.bankInfo || paymentDetails.duitnowQrUrl))
  const waHref = paymentDetails?.whatsappPhone
    ? `https://wa.me/${whatsappDigits(paymentDetails.whatsappPhone)}?text=${encodeURIComponent(`Assalamualaikum, saya ingin bertanya tentang bayaran tempahan ${order.orderNumber}.`)}`
    : null
  const showPaymentSection = manualMethod
    && balanceSen > 0
    && order.paymentStatus !== 'refunded'
    && order.orderStatus !== 'cancelled'

  return (
    <div className="bk-shop" lang="ms">
      <title>{pageTitle}</title>
      <link rel="icon" href={ketupat} type="image/svg+xml" />

      <header className="bk-shop-header">
        <div className="bk-shop-container bk-shop-header-inner">
          <div className="bk-shop-brand" style={{ cursor: 'default' }}>
            <span className="bk-shop-brand-frame">
              <img
                className="bk-shop-brand-logo is-mark"
                src={ketupat}
                width={40}
                height={40}
                alt=""
              />
            </span>
            <span className="bk-shop-brand-name">{shopName}</span>
          </div>

          <span className={`bk-track-badge ${PAYMENT_BADGE_CLASS[order.paymentStatus]}`}>
            <span className="bk-track-badge-dot" aria-hidden="true" />
            {PAYMENT_STATUS_LABELS[order.paymentStatus]}
          </span>
        </div>
      </header>

      <main className="bk-track-page">
        <div className="bk-shop-container bk-track-wrap">
          <section className="bk-track-hero" aria-label="Ringkasan status tempahan">
            <div className="bk-track-hero-main">
              <div>
                <p className="bk-track-eyebrow">Semakan Tempahan</p>
                <h1 className="bk-track-order-no">{order.orderNumber}</h1>
                <p className="bk-track-meta">
                  {`Dihantar pada ${formatDateTimeDMY(order.createdAt)}`}
                </p>
                <div className="bk-track-pills">
                  <span className={`bk-track-badge is-on-dark ${ORDER_BADGE_CLASS[order.orderStatus]}`}>
                    {ORDER_STATUS_LABELS[order.orderStatus]}
                  </span>
                  <span className={`bk-track-badge is-on-dark ${PAYMENT_BADGE_CLASS[order.paymentStatus]}`}>
                    {PAYMENT_STATUS_LABELS[order.paymentStatus]}
                  </span>
                </div>
              </div>

              <div className="bk-track-balance-box">
                <span>{balanceSen > 0 ? 'Baki belum dibayar' : 'Status bayaran'}</span>
                <strong>{balanceSen > 0 ? formatRM(balanceSen) : 'Lunas'}</strong>
                <small>{`${formatRM(order.amountPaidSen)} / ${formatRM(order.totalSen)} dibayar`}</small>
              </div>
            </div>

            <div className="bk-track-progress" aria-label={`Kemajuan bayaran ${paidPercent}%`}>
              <div className="bk-track-progress-bar">
                <span style={{ width: `${paidPercent}%` }} />
              </div>
              <div className="bk-track-progress-label">
                <span>{`Bayaran diterima: ${paidPercent}%`}</span>
                <span>{`Jumlah: ${formatRM(order.totalSen)}`}</span>
              </div>
            </div>
          </section>

          {proofError ? <p className="bk-shop-error" role="alert">{proofError}</p> : null}
          {proofSuccess ? <p className="bk-shop-success-box" role="status">{proofSuccess}</p> : null}

          <div className="bk-track-grid">
            <div className="bk-track-main">
              {showPaymentSection ? (
                <section className="bk-track-card" aria-labelledby="track-pay-title">
                  <div className="bk-track-card-head">
                    <div>
                      <h2 className="bk-shop-h3" id="track-pay-title">
                        {isPreorder && order.amountPaidSen > 0 ? 'Bayar baki tempahan' : 'Bayaran & muat naik resit'}
                      </h2>
                      <p className="bk-track-card-sub">
                        {pendingPayment
                          ? 'Resit anda sedang menunggu semakan peniaga. Muat naik resit baharu akan dibuka selepas semakan selesai.'
                          : installmentSteps.length > 1
                            ? `Pindahkan mengikut jadual ${installmentSteps.length} kali bayaran, kemudian muat naik resit di bawah.`
                            : `Buat bayaran penuh terus kepada ${shopName}, kemudian muat naik resit di bawah.`}
                      </p>
                    </div>
                  </div>

                  {pendingPayment ? (
                    <div className="bk-track-pending">
                      <span className="bk-track-pending-icon" aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="9" />
                          <path d="M12 7v5l3 2" />
                        </svg>
                      </span>
                      <div className="bk-track-pending-body">
                        <strong>{`${ORDER_PAYMENT_KIND_LABELS[pendingPayment.kind]} · ${formatRM(pendingPayment.amountSen)}`}</strong>
                        <p>{`Menunggu semakan peniaga · dihantar ${formatDateTimeDMY(pendingPayment.createdAt)}`}</p>
                        <a href={pendingPayment.proofUrl} target="_blank" rel="noreferrer">
                          Lihat resit dihantar ↗
                        </a>
                      </div>
                    </div>
                  ) : null}

                  {installmentSteps.length > 1 ? (
                    <div className="bk-shop-pay-schedule">
                      <p className="bk-shop-label">{`Jadual bayaran kedai (${installmentSteps.length} kali)`}</p>
                      <div className="bk-shop-pay-steps">
                        {installmentSteps.map((step) => (
                          <div className={`bk-shop-pay-step${step.isPaid ? ' is-paid' : ''}`} key={step.number}>
                            <span>{`Bayaran ${step.number}${step.isPaid ? ' ✓' : ''}`}</span>
                            <small>{`${step.percent}%`}</small>
                            <strong>{formatRM(step.amountSen)}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {hasBankDetails ? (
                    <div className="bk-shop-bank" style={{ marginTop: 0 }}>
                      <p className="bk-shop-label">Maklumat bayaran kedai</p>
                      <div className="bk-shop-bank-layout">
                        {paymentDetails?.duitnowQrUrl ? (
                          <div className="bk-shop-qr">
                            <img
                              src={paymentDetails.duitnowQrUrl}
                              width={160}
                              height={160}
                              alt={`DuitNow QR ${shopName}`}
                              decoding="async"
                            />
                          </div>
                        ) : null}
                        {paymentDetails?.bankInfo ? (
                          <p className="bk-shop-bank-info">{paymentDetails.bankInfo}</p>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  {canSubmitPayment ? (
                    <div className="bk-track-pay-action">
                      <span className="bk-shop-label">
                        {paymentOptions.length > 1 ? 'Pilih jumlah bayaran sekarang' : 'Jumlah bayaran'}
                      </span>

                      {paymentOptions.length > 1 ? (
                        <div className="bk-shop-radios" role="radiogroup" aria-label="Pilih jumlah bayaran">
                          {paymentOptions.map((option) => {
                            const selected = activeOption?.amountSen === option.amountSen
                            return (
                              <label
                                key={option.amountSen}
                                className={`bk-shop-radio${selected ? ' is-selected' : ''}`}
                              >
                                <input
                                  type="radio"
                                  name="track-payment-option"
                                  checked={selected}
                                  onChange={() => setSelectedAmountSen(option.amountSen)}
                                />
                                <span className="bk-shop-radio-text">
                                  <span>
                                    {option.label}
                                    <small className="bk-shop-radio-sub">{option.description}</small>
                                  </span>
                                  <span className="bk-shop-radio-fee">{formatRM(option.amountSen)}</span>
                                </span>
                              </label>
                            )
                          })}
                        </div>
                      ) : activeOption ? (
                        <div className="bk-shop-pay-single">
                          <div>
                            <strong>{activeOption.label}</strong>
                            <small>{activeOption.description}</small>
                          </div>
                          <span className="bk-shop-pay-single-amt">{formatRM(activeOption.amountSen)}</span>
                        </div>
                      ) : null}

                      <div className="bk-track-pay-btns">
                        <button
                          type="button"
                          className="bk-shop-btn is-block"
                          disabled={uploading || !activeOption}
                          onClick={chooseProof}
                        >
                          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M12 16V4m0 0-4 4m4-4 4 4" />
                            <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
                          </svg>
                          {uploading
                            ? 'Memuat naik…'
                            : activeOption
                              ? `Muat naik resit · ${formatRM(activeOption.amountSen)}`
                              : 'Muat naik resit bayaran'}
                        </button>
                        <input
                          ref={fileRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          style={{ display: 'none' }}
                          onChange={(event) => {
                            void handleProofUpload(event.target.files?.[0])
                            event.target.value = ''
                          }}
                        />
                        {waHref ? (
                          <a className="bk-shop-btn is-ghost is-block" href={waHref} target="_blank" rel="noreferrer">
                            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20.5l1.6-5.2A8.5 8.5 0 1 1 21 11.5Z" />
                            </svg>
                            {`Tanya ${shopName} di WhatsApp`}
                          </a>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </section>
              ) : null}

              {order.payments.length > 0 || order.paymentProofUrl ? (
                <section className="bk-track-card" aria-labelledby="track-history-title">
                  <div className="bk-track-card-head">
                    <div>
                      <h2 className="bk-shop-h3" id="track-history-title">Sejarah pembayaran</h2>
                      <p className="bk-track-card-sub">
                        Setiap resit deposit dan baki disimpan berasingan untuk semakan peniaga.
                      </p>
                    </div>
                    {order.payments.length > 0 ? (
                      <span className="bk-shop-summary-badge">{`${order.payments.length} resit`}</span>
                    ) : null}
                  </div>

                  {order.payments.length > 0 ? (
                    <div className="bk-track-receipts">
                      {order.payments.map((payment) => (
                        <article className="bk-track-receipt" key={payment.id}>
                          <div className="bk-track-receipt-body">
                            <div className="bk-track-receipt-top">
                              <strong>{ORDER_PAYMENT_KIND_LABELS[payment.kind]}</strong>
                              <span className={`bk-track-badge ${RECEIPT_BADGE_CLASS[payment.status]}`}>
                                {ORDER_PAYMENT_STATUS_LABELS[payment.status]}
                              </span>
                            </div>
                            <p className="bk-track-receipt-time">
                              {formatDateTimeDMY(payment.createdAt)}
                              {payment.reviewedAt ? ` · Disemak ${formatDateTimeDMY(payment.reviewedAt)}` : ''}
                            </p>
                            {payment.status === 'rejected' && payment.rejectionReason ? (
                              <p className="bk-track-receipt-reject">
                                {`Sebab ditolak: ${payment.rejectionReason}`}
                              </p>
                            ) : null}
                          </div>
                          <div className="bk-track-receipt-side">
                            <strong>{formatRM(payment.amountSen)}</strong>
                            <a href={payment.proofUrl} target="_blank" rel="noreferrer">
                              Lihat resit ↗
                            </a>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : null}

                  {order.paymentProofUrl
                    && !order.payments.some((payment) => payment.proofUrl === order.paymentProofUrl) ? (
                      <a
                        className="bk-track-legacy-link"
                        href={order.paymentProofUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Lihat bukti bayaran terdahulu ↗
                      </a>
                    ) : null}
                </section>
              ) : null}

            </div>

            <aside className="bk-track-side">
              <section className="bk-track-card" aria-labelledby="track-items-title">
                <div className="bk-track-card-head">
                  <h2 className="bk-shop-h3" id="track-items-title">Ringkasan tempahan</h2>
                  <span className="bk-shop-summary-badge">
                    {`${order.items.reduce((sum, item) => sum + item.quantity, 0)} balang`}
                  </span>
                </div>

                <div className="bk-track-items">
                  {order.items.map((item) => (
                    <div className="bk-track-item" key={item.id}>
                      <div>
                        <strong>{item.productName}</strong>
                        <small>
                          {`${item.quantity} × ${formatRM(item.unitPriceSen)} · ${SALE_TYPE_LABELS[item.saleType]} · ${item.piecesPerJar} biji/balang`}
                        </small>
                      </div>
                      <span>{formatRM(item.lineTotalSen)}</span>
                    </div>
                  ))}
                </div>

                <div className="bk-track-totals">
                  <div>
                    <span>Subtotal</span>
                    <span>{formatRM(order.subtotalSen)}</span>
                  </div>
                  <div>
                    <span>Caj penghantaran</span>
                    <span>{order.deliveryFeeSen > 0 ? formatRM(order.deliveryFeeSen) : 'Percuma'}</span>
                  </div>
                  <div className="is-total">
                    <span>Jumlah keseluruhan</span>
                    <span>{formatRM(order.totalSen)}</span>
                  </div>
                  <div className="is-paid">
                    <span>Sudah dibayar</span>
                    <span>{formatRM(order.amountPaidSen)}</span>
                  </div>
                  <div className="is-balance">
                    <span>Baki belum dibayar</span>
                    <span>{formatRM(balanceSen)}</span>
                  </div>
                </div>
              </section>

              <section className="bk-track-card" aria-labelledby="track-info-title">
                <h2 className="bk-shop-h3" id="track-info-title">Maklumat penerimaan</h2>
                <dl className="bk-track-dl">
                  <div>
                    <dt>Kaedah serahan</dt>
                    <dd>{FULFILLMENT_LABELS[order.fulfillmentMethod]}</dd>
                  </div>
                  {order.fulfillmentMethod !== 'pickup' ? (
                    <div>
                      <dt>Alamat penghantaran</dt>
                      <dd>{order.deliveryAddress ?? '—'}</dd>
                    </div>
                  ) : null}
                  <div>
                    <dt>Kaedah bayaran</dt>
                    <dd>{PAYMENT_METHOD_LABELS[order.paymentMethod]}</dd>
                  </div>
                  <div>
                    <dt>Nama penerima</dt>
                    <dd>{order.customerName}</dd>
                  </div>
                </dl>
                {waHref && !canSubmitPayment ? (
                  <a className="bk-shop-btn is-ghost is-block" href={waHref} target="_blank" rel="noreferrer">
                    {`Hubungi ${shopName} di WhatsApp`}
                  </a>
                ) : null}
              </section>
            </aside>
          </div>
        </div>
      </main>

      <footer className="bk-track-footer">
        <div className="bk-shop-container bk-track-footer-inner">
          <span>{`© ${new Date().getFullYear()} ${shopName}`}</span>
          <span>Dikuasakan oleh BookingKuih</span>
        </div>
      </footer>
    </div>
  )
}
