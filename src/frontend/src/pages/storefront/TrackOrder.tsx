import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  ApiErrorException,
  FULFILLMENT_LABELS,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  SALE_TYPE_LABELS,
  api,
  formatDateTime,
  formatRM,
  type PublicOrderResource,
} from '../../lib/api'
import { OrderBadge, PaymentBadge } from '../merchant/shared'
import ketupat from '../../assets/images/ketupat.svg'

export default function TrackOrder() {
  const { token = '' } = useParams()
  const [order, setOrder] = useState<PublicOrderResource | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [proofError, setProofError] = useState('')
  const [proofSuccess, setProofSuccess] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function load() {
    const data = await api.trackOrder(token)
    setOrder(data)
  }

  useEffect(() => {
    load()
      .catch((err: unknown) => {
        setError(err instanceof ApiErrorException ? 'Pautan tracking tidak sah atau order tidak ditemui.' : 'Gagal memuatkan order.')
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function handleProofUpload(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setProofError('')
    setProofSuccess('')
    try {
      const uploaded = await api.uploadPaymentProof(file)
      const updated = await api.submitPaymentProof(token, uploaded.url)
      setOrder(updated)
      setProofSuccess('Bukti bayaran diterima. Peniaga akan menyemaknya tidak lama lagi.')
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

  const balanceSen = order.totalSen - order.amountPaidSen
  const manualMethod = order.paymentMethod === 'manual_transfer' || order.paymentMethod === 'duitnow_qr'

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

      <div className="bk-grid-2" style={{ marginTop: 16 }}>
        <div className="bk-card">
          <div className="bk-metric-label">Penerimaan</div>
          <div style={{ marginTop: 6 }}>
            <strong>{FULFILLMENT_LABELS[order.fulfillmentMethod]}</strong>
            {order.fulfillmentMethod === 'pickup' ? (
              <div>{order.pickupDate ?? '—'}{order.pickupSlot ? ` · ${order.pickupSlot}` : ''}</div>
            ) : (
              <div>{order.deliveryAddress ?? '—'} {order.pickupDate}</div>
            )}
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

      {manualMethod && order.paymentStatus !== 'fully_paid' && order.paymentStatus !== 'refunded' ? (
        <div className="bk-card" style={{ marginTop: 16 }}>
          <h2 style={{ fontWeight: 700 }}>Hantar bukti bayaran</h2>
          <p style={{ fontSize: 13.5, color: '#6e6e73', marginTop: 6 }}>
            {order.paymentProofUrl
              ? 'Anda telah menghantar bukti bayaran. Peniaga sedang menyemaknya — anda boleh hantar semula jika perlu.'
              : 'Buat bayaran kepada peniaga, kemudian muat naik tangkap layar/resit di sini. Peniaga akan mengesahkan status bayaran anda.'}
          </p>
          {order.paymentProofUrl ? (
            <p style={{ marginTop: 8 }}>
              <a href={order.paymentProofUrl} target="_blank" rel="noreferrer">Lihat bukti semasa</a>
            </p>
          ) : null}
          <div style={{ marginTop: 12 }}>
            <button
              type="button"
              className="apple-btn-primary"
              style={{ width: 'auto', padding: '11px 22px' }}
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              {uploading ? 'Memuat naik…' : order.paymentProofUrl ? 'Muat naik bukti baharu' : 'Muat naik bukti bayaran'}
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
        </div>
      ) : null}
    </div>
  )
}
