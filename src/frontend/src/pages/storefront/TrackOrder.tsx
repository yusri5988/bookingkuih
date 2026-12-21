import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import '../../merchant.css'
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
  formatDateTime,
  formatRM,
  rmInputValue,
  senFromRMInput,
  whatsappDigits,
  type OrderPaymentStatus,
  type PublicOrderResource,
} from '../../lib/api'
import { OrderBadge, PaymentBadge } from '../merchant/shared'
import ketupat from '../../assets/images/ketupat.svg'

const PAYMENT_RECEIPT_BADGE: Record<OrderPaymentStatus, string> = {
  pending_review: 'bk-badge-purple',
  approved: 'apple-badge-green',
  rejected: 'bk-badge-red',
}

export default function TrackOrder() {
  const { token = '' } = useParams()
  const [order, setOrder] = useState<PublicOrderResource | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [proofError, setProofError] = useState('')
  const [proofSuccess, setProofSuccess] = useState('')
  const [uploading, setUploading] = useState(false)
  const [amountRm, setAmountRm] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  async function load() {
    const data = await api.trackOrder(token)
    setOrder(data)
    setAmountRm(rmInputValue(Math.max(0, data.totalSen - data.amountPaidSen)))
  }

  useEffect(() => {
    load()
      .catch((err: unknown) => {
        setError(err instanceof ApiErrorException ? 'Pautan tracking tidak sah atau order tidak ditemui.' : 'Gagal memuatkan order.')
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  function validateAmount(): number | null {
    if (!order) return null
    const outstandingSen = Math.max(0, order.totalSen - order.amountPaidSen)
    const amountSen = senFromRMInput(amountRm)
    if (amountSen === null || amountSen <= 0) {
      setProofError('Sila masukkan jumlah bayaran yang sah.')
      return null
    }
    if (amountSen > outstandingSen) {
      setProofError(`Jumlah bayaran tidak boleh melebihi baki ${formatRM(outstandingSen)}.`)
      return null
    }
    const isPreorder = order.items.some((item) => item.saleType === 'preorder')
    if (!isPreorder && amountSen !== outstandingSen) {
      setProofError('Tempahan ready stock mesti dibayar penuh.')
      return null
    }
    return amountSen
  }

  function chooseProof() {
    setProofError('')
    setProofSuccess('')
    if (validateAmount() !== null) fileRef.current?.click()
  }

  async function handleProofUpload(file: File | undefined) {
    if (!file || !order) return
    const amountSen = validateAmount()
    if (amountSen === null) return

    setUploading(true)
    setProofError('')
    setProofSuccess('')
    try {
      const uploaded = await api.uploadPaymentProof(file)
      const updated = await api.submitPaymentProof(token, uploaded.url, amountSen)
      setOrder(updated)
      setAmountRm(rmInputValue(Math.max(0, updated.totalSen - updated.amountPaidSen)))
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

  const pageHead = (
    <>
      <title>{order ? `Status ${order.orderNumber} | BookingKuih` : 'Semak Tempahan | BookingKuih'}</title>
      <link rel="icon" href={ketupat} type="image/svg+xml" />
    </>
  )

  if (loading) {
    return (
      <div className="bk-store-wrap">
        {pageHead}
        <div className="bk-empty">Memuatkan status order…</div>
      </div>
    )
  }

  if (error || !order) {
    return (
      <div className="bk-store-wrap">
        {pageHead}
        <div className="bk-alert-error">{error || 'Order tidak ditemui.'}</div>
        <p style={{ color: '#6e6e73' }}>Sila semak pautan tracking yang anda terima daripada peniaga.</p>
      </div>
    )
  }

  const balanceSen = Math.max(0, order.totalSen - order.amountPaidSen)
  const manualMethod = order.paymentMethod === 'manual_transfer' || order.paymentMethod === 'duitnow_qr'
  const isPreorder = order.items.some((item) => item.saleType === 'preorder')
  const pendingPayment = order.payments.find((payment) => payment.status === 'pending_review')
  const canSubmitPayment = manualMethod
    && balanceSen > 0
    && order.paymentStatus !== 'refunded'
    && order.orderStatus !== 'cancelled'
    && !pendingPayment
  const paymentDetails = order.paymentDetails
  const hasBankDetails = Boolean(paymentDetails && (paymentDetails.bankInfo || paymentDetails.duitnowQrUrl))

  return (
    <div className="bk-store-wrap" style={{ maxWidth: 760, paddingBottom: 40 }}>
      {pageHead}
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>Status order {order.orderNumber}</h1>
          <p style={{ color: '#6e6e73', fontSize: 13.5, marginTop: 4 }}>{formatDateTime(order.createdAt)}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <PaymentBadge status={order.paymentStatus} />
          <OrderBadge status={order.orderStatus} />
        </div>
      </div>

      {proofError ? <div className="bk-alert-error" style={{ marginTop: 16 }}>{proofError}</div> : null}
      {proofSuccess ? <div className="bk-alert-success" style={{ marginTop: 16 }}>{proofSuccess}</div> : null}

      <div className="bk-card" style={{ marginTop: 18 }}>
        <h2 style={{ fontWeight: 700, marginBottom: 10 }}>Item ditempah</h2>
        {order.items.map((item) => (
          <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
            <span>
              {item.productName}
              {' '}× {item.quantity}
              <span style={{ color: '#6e6e73', fontSize: 12.5 }}>
                {' '}· {SALE_TYPE_LABELS[item.saleType]} · {item.piecesPerJar} biji/balang
              </span>
            </span>
            <span>{formatRM(item.lineTotalSen)}</span>
          </div>
        ))}
        <div style={{ maxWidth: 320, marginLeft: 'auto', marginTop: 12, fontSize: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Subtotal</span>
            <span>{formatRM(order.subtotalSen)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Caj penghantaran</span>
            <span>{formatRM(order.deliveryFeeSen)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginTop: 6 }}>
            <span>Jumlah keseluruhan</span>
            <span>{formatRM(order.totalSen)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Sudah dibayar</span>
            <span>{formatRM(order.amountPaidSen)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
            <span>Baki belum dibayar</span>
            <span>{formatRM(balanceSen)}</span>
          </div>
        </div>
      </div>

      {manualMethod && hasBankDetails && balanceSen > 0 ? (
        <div className="bk-card" style={{ marginTop: 16 }}>
          <h2 style={{ fontWeight: 700 }}>Cara membuat bayaran</h2>
          <p style={{ fontSize: 13.5, color: '#6e6e73', marginTop: 6 }}>
            Bayaran dibuat terus kepada {paymentDetails?.shopName}. Selepas itu, muat naik resit di bawah.
          </p>
          {paymentDetails?.bankInfo ? (
            <div style={{ marginTop: 12 }}>
              <div className="bk-metric-label">Maklumat bank / DuitNow</div>
              <div style={{ marginTop: 6, whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{paymentDetails.bankInfo}</div>
            </div>
          ) : null}
          {paymentDetails?.duitnowQrUrl ? (
            <div style={{ marginTop: 14 }}>
              <div className="bk-metric-label">DuitNow QR</div>
              <img
                src={paymentDetails.duitnowQrUrl}
                alt={`DuitNow QR ${paymentDetails.shopName}`}
                style={{ display: 'block', width: 'min(100%, 240px)', marginTop: 8, borderRadius: 12, border: '1px solid rgba(0,0,0,0.08)' }}
              />
            </div>
          ) : null}
          {paymentDetails?.whatsappPhone ? (
            <p style={{ marginTop: 12, fontSize: 13.5 }}>
              Ada pertanyaan?{' '}
              <a
                href={`https://wa.me/${whatsappDigits(paymentDetails.whatsappPhone)}?text=${encodeURIComponent(`Assalamualaikum, saya ingin bertanya tentang bayaran order ${order.orderNumber}.`)}`}
                target="_blank"
                rel="noreferrer"
              >
                Hubungi {paymentDetails.shopName} melalui WhatsApp
              </a>
            </p>
          ) : null}
        </div>
      ) : null}

      {order.payments.length > 0 || order.paymentProofUrl ? (
        <div className="bk-card" style={{ marginTop: 16 }}>
          <h2 style={{ fontWeight: 700 }}>Sejarah pembayaran</h2>
          <p style={{ fontSize: 13.5, color: '#6e6e73', marginTop: 6 }}>
            Setiap resit deposit dan baki disimpan berasingan untuk semakan peniaga.
          </p>
          {order.payments.length > 0 ? (
            <div style={{ marginTop: 12 }}>
              {order.payments.map((payment) => (
                <article
                  key={payment.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr) auto',
                    gap: 10,
                    padding: '12px 0',
                    borderBottom: '1px solid rgba(0,0,0,0.06)',
                  }}
                >
                  <div>
                    <strong>{ORDER_PAYMENT_KIND_LABELS[payment.kind]}</strong>
                    <div style={{ color: '#6e6e73', fontSize: 12.5, marginTop: 3 }}>
                      {formatDateTime(payment.createdAt)}
                      {payment.reviewedAt ? ` · Disemak ${formatDateTime(payment.reviewedAt)}` : ''}
                    </div>
                    <div style={{ marginTop: 5 }}>
                      <a href={payment.proofUrl} target="_blank" rel="noreferrer">Lihat resit ↗</a>
                    </div>
                    {payment.status === 'rejected' && payment.rejectionReason ? (
                      <p style={{ color: '#b42318', fontSize: 13, marginTop: 5 }}>
                        Sebab ditolak: {payment.rejectionReason}
                      </p>
                    ) : null}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <strong>{formatRM(payment.amountSen)}</strong>
                    <div style={{ marginTop: 6 }}>
                      <span className={`apple-badge ${PAYMENT_RECEIPT_BADGE[payment.status]}`}>
                        {ORDER_PAYMENT_STATUS_LABELS[payment.status]}
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : order.paymentProofUrl ? (
            <p style={{ marginTop: 10 }}>
              <a href={order.paymentProofUrl} target="_blank" rel="noreferrer">Lihat bukti bayaran semasa ↗</a>
            </p>
          ) : null}
          {order.payments.length > 0
            && order.paymentProofUrl
            && !order.payments.some((payment) => payment.proofUrl === order.paymentProofUrl) ? (
              <p style={{ marginTop: 10 }}>
                <a href={order.paymentProofUrl} target="_blank" rel="noreferrer">
                  Lihat bukti bayaran terdahulu ↗
                </a>
              </p>
            ) : null}
        </div>
      ) : null}

      <div className="bk-grid-2" style={{ marginTop: 16 }}>
        <div className="bk-card">
          <div className="bk-metric-label">Penerimaan</div>
          <div style={{ marginTop: 6 }}>
            <strong>{FULFILLMENT_LABELS[order.fulfillmentMethod]}</strong>
            {order.fulfillmentMethod !== 'pickup' ? (
              <div>{order.deliveryAddress ?? '—'}</div>
            ) : null}
          </div>
          <div className="bk-metric-label" style={{ marginTop: 14 }}>Pembayaran</div>
          <div style={{ marginTop: 6 }}>
            {PAYMENT_METHOD_LABELS[order.paymentMethod]} · {PAYMENT_STATUS_LABELS[order.paymentStatus]}
          </div>
        </div>

        <div className="bk-card">
          <div className="bk-metric-label">Perjalanan order</div>
          <ol style={{ marginTop: 8, paddingLeft: 18, fontSize: 14, lineHeight: 1.8 }}>
            <li>{ORDER_STATUS_LABELS.received}</li>
            <li>{ORDER_STATUS_LABELS.confirmed}</li>
            <li>{ORDER_STATUS_LABELS.preparing}</li>
            <li>{order.fulfillmentMethod === 'pickup' ? ORDER_STATUS_LABELS.ready_for_pickup : ORDER_STATUS_LABELS.out_for_delivery}</li>
            <li>{ORDER_STATUS_LABELS.completed}</li>
          </ol>
          <p style={{ fontSize: 13, color: '#6e6e73', marginTop: 6 }}>
            Status semasa: <strong style={{ color: '#1d1d1f' }}>{ORDER_STATUS_LABELS[order.orderStatus]}</strong>
          </p>
        </div>
      </div>

      {manualMethod && balanceSen > 0 && order.paymentStatus !== 'refunded' && order.orderStatus !== 'cancelled' ? (
        <div className="bk-card" style={{ marginTop: 16 }}>
          <h2 style={{ fontWeight: 700 }}>
            {isPreorder && order.amountPaidSen > 0 ? 'Bayar baki tempahan' : 'Hantar bukti bayaran'}
          </h2>
          <p style={{ fontSize: 13.5, color: '#6e6e73', marginTop: 6 }}>
            {pendingPayment
              ? 'Resit anda sedang menunggu semakan peniaga. Anda boleh memuat naik resit baharu selepas semakan selesai.'
              : isPreorder
                ? 'Masukkan jumlah yang telah dibayar. Anda boleh bayar deposit dahulu dan jelaskan baki menggunakan pautan tracking yang sama.'
                : 'Buat bayaran penuh kepada peniaga, kemudian muat naik tangkap layar/resit di sini.'}
          </p>

          {canSubmitPayment ? (
            <>
              <div className="apple-input-group" style={{ marginTop: 14, maxWidth: 320 }}>
                <label className="apple-label" htmlFor="payment-amount">Jumlah bayaran (RM)</label>
                <div className={`mk-input-addon${!isPreorder ? ' is-readonly' : ''}`}>
                  <span>RM</span>
                  <input
                    id="payment-amount"
                    className="apple-input"
                    inputMode="decimal"
                    value={amountRm}
                    readOnly={!isPreorder}
                    onChange={(event) => setAmountRm(event.target.value)}
                  />
                </div>
                <small className="mk-detail-hint">
                  {isPreorder
                    ? `Baki belum dibayar: ${formatRM(balanceSen)}. Untuk deposit, masukkan jumlah deposit sahaja.`
                    : `Bayaran penuh: ${formatRM(balanceSen)}.`}
                </small>
              </div>
              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="apple-btn-primary"
                  style={{ width: 'auto', padding: '11px 22px' }}
                  disabled={uploading}
                  onClick={chooseProof}
                >
                  {uploading
                    ? 'Memuat naik…'
                    : isPreorder && order.amountPaidSen > 0
                      ? 'Muat naik resit baki'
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
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}