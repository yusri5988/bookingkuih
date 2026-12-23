import { preorderOpen } from '../../../../helpers/sales'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ApiErrorException,
  api,
  buildInstallmentSchedule,
  buildPaymentOptions,
  effectiveInstallmentPercentages,
  formatDate,
  formatRM,
  type PublicOrderResource,
  type StorefrontResource,
} from '../../lib/api'
import { ShopHeader } from './ShopHeader'
import { ShopFooter } from './ShopFooter'
import { shopBasePath } from './cart'
import ketupat from '../../assets/images/ketupat.svg'
import './storefront.css'

type ConfirmationLocationState = {
  initialOrder?: PublicOrderResource
} | null

export default function OrderConfirmation() {
  const { slug = '', token = '' } = useParams()
  return <OrderConfirmationPage key={`${slug}:${token}`} slug={slug} token={token} />
}

function OrderConfirmationPage({ slug, token }: { slug: string; token: string }) {
  const navigate = useNavigate()
  const location = useLocation()
  const basePath = shopBasePath(slug, location.pathname)
  const navState = location.state as ConfirmationLocationState

  const [storefront, setStorefront] = useState<StorefrontResource | null>(null)
  const [order, setOrder] = useState<PublicOrderResource | null>(navState?.initialOrder ?? null)
  const [loading, setLoading] = useState(!navState?.initialOrder)
  const [loadError, setLoadError] = useState('')
  const [copied, setCopied] = useState(false)
  const [selectedPayAmountSen, setSelectedPayAmountSen] = useState<number | null>(() => {
    const initial = navState?.initialOrder
    if (!initial) return null
    const schedule = effectiveInstallmentPercentages(
      initial.items.some((item) => item.saleType === 'preorder'),
      initial.paymentDetails?.paymentInstallments,
    )
    return buildPaymentOptions(initial.totalSen, initial.amountPaidSen, schedule)[0]?.amountSen ?? null
  })
  const [paymentProofError, setPaymentProofError] = useState('')
  const [paymentProofSuccess, setPaymentProofSuccess] = useState('')
  const [uploadingProof, setUploadingProof] = useState(false)
  const proofInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let cancelled = false
    api
      .getStorefront(slug)
      .then((data) => {
        if (!cancelled) setStorefront(data)
      })
      .catch(() => {
        // Order details already carry shop payment info; footer stays optional if shop fetch fails.
      })

    api
      .trackOrder(token)
      .then((data) => {
        if (cancelled) return
        const schedule = effectiveInstallmentPercentages(
          data.items.some((item) => item.saleType === 'preorder'),
          data.paymentDetails?.paymentInstallments,
        )
        const options = buildPaymentOptions(data.totalSen, data.amountPaidSen, schedule)
        setOrder(data)
        setSelectedPayAmountSen((prev) =>
          options.some((option) => option.amountSen === prev) ? prev : (options[0]?.amountSen ?? null),
        )
      })
      .catch((err: unknown) => {
        if (cancelled || navState?.initialOrder) return
        setLoadError(
          err instanceof ApiErrorException
            ? 'Pautan pengesahan tempahan tidak sah atau tempahan tidak ditemui.'
            : 'Gagal memuatkan maklumat tempahan.',
        )
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, token])

  async function handleProofUpload(file: File | undefined) {
    if (!file || !order) return
    const isPreorder = order.items.some((item) => item.saleType === 'preorder')
    const schedule = effectiveInstallmentPercentages(
      isPreorder,
      order.paymentDetails?.paymentInstallments ?? storefront?.shop.paymentInstallments,
    )
    const options = buildPaymentOptions(order.totalSen, order.amountPaidSen, schedule)
    const chosen = options.find((option) => option.amountSen === selectedPayAmountSen) ?? options[0]
    if (!chosen) {
      setPaymentProofError('Tiada baki bayaran yang perlu dijelaskan.')
      return
    }

    setUploadingProof(true)
    setPaymentProofError('')
    setPaymentProofSuccess('')
    try {
      const uploaded = await api.uploadPaymentProof(file)
      const updated = await api.submitPaymentProof(token, uploaded.url, chosen.amountSen)
      const nextSchedule = effectiveInstallmentPercentages(
        updated.items.some((item) => item.saleType === 'preorder'),
        updated.paymentDetails?.paymentInstallments ?? storefront?.shop.paymentInstallments,
      )
      const nextOptions = buildPaymentOptions(updated.totalSen, updated.amountPaidSen, nextSchedule)
      setOrder(updated)
      setSelectedPayAmountSen(nextOptions[0]?.amountSen ?? null)
      setPaymentProofSuccess('Resit diterima. Peniaga akan menyemaknya tidak lama lagi.')
    } catch (err) {
      setPaymentProofError(
        err instanceof ApiErrorException
          ? (Object.values(err.errors ?? {}).flat().join(' ') || err.message)
          : 'Muat naik bukti bayaran gagal.',
      )
    } finally {
      setUploadingProof(false)
    }
  }

  if (loading) {
    return (
      <div className="bk-shop" lang="ms" aria-busy="true">
        <div className="bk-shop-skel-header">
          <div className="bk-shop-container bk-shop-skel-brand">
            <div className="bk-shop-skel bk-shop-skel-logo" />
            <div className="bk-shop-skel bk-shop-skel-title" />
          </div>
        </div>
        <main className="bk-shop-done">
          <div className="bk-shop-container bk-shop-done-inner">
            <div className="bk-shop-skel" style={{ height: 180, borderRadius: 18 }} />
            <div className="bk-shop-skel" style={{ height: 220, borderRadius: 18 }} />
          </div>
        </main>
      </div>
    )
  }

  if (loadError || !order) {
    return (
      <div className="bk-shop" lang="ms">
        <main className="bk-shop-state">
          <img src={ketupat} width={44} height={48} alt="" />
          <p className="bk-shop-eyebrow">Pautan tidak sah</p>
          <h1 className="bk-shop-state-title">Tempahan tidak ditemui</h1>
          <p className="bk-shop-state-text">{loadError || 'Pautan pengesahan ini tidak sah atau sudah tamat tempoh.'}</p>
          <Link className="bk-shop-btn" to={basePath} style={{ marginTop: 12 }}>
            Kembali ke kedai
          </Link>
        </main>
      </div>
    )
  }

  const shop = storefront?.shop ?? null
  const shopName = order.paymentDetails?.shopName ?? shop?.name ?? 'BookingKuih'
  const trackingUrl = `${window.location.origin}/track/${token}`
  const outstandingSen = Math.max(0, order.totalSen - order.amountPaidSen)
  const isPreorder = order.items.some((item) => item.saleType === 'preorder')
  const schedule = effectiveInstallmentPercentages(
    isPreorder,
    order.paymentDetails?.paymentInstallments ?? shop?.paymentInstallments,
  )
  const installmentSteps = buildInstallmentSchedule(order.totalSen, order.amountPaidSen, schedule)
  const paymentOptions = buildPaymentOptions(order.totalSen, order.amountPaidSen, schedule)
  const activeOption =
    paymentOptions.find((option) => option.amountSen === selectedPayAmountSen) ?? paymentOptions[0] ?? null
  const manualMethod = order.paymentMethod === 'manual_transfer' || order.paymentMethod === 'duitnow_qr'
  const pendingPayment = order.payments.some((payment) => payment.status === 'pending_review')
  const canPay = Boolean(
    manualMethod
    && outstandingSen > 0
    && order.paymentStatus !== 'refunded'
    && order.orderStatus !== 'cancelled'
    && !pendingPayment,
  )
  const bankInfo = order.paymentDetails?.bankInfo ?? shop?.bankInfo ?? null
  const qrUrl = order.paymentDetails?.duitnowQrUrl ?? shop?.duitnowQrUrl ?? null

  const statusLabel = storefront?.canOrder ? 'Tempahan dibuka' : 'Tempahan ditutup'
  const closeAtLabel = storefront?.canOrder && shop?.orderCloseAt
    ? new Date(shop.orderCloseAt).toLocaleString('ms-MY', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Kuala_Lumpur',
      })
    : null
  const hasPreorderProducts = shop?.saleType === 'preorder'
  const openPreorderCount = storefront && shop && storefront.canOrder && preorderOpen(shop)
    ? storefront.products.length
    : 0
  const preorderCloseSummary = shop?.preorderClose
    ? formatDate(shop.preorderClose)
    : closeAtLabel ?? 'Mengikut jadual kedai'
  const preorderReadySummary = shop?.preorderReady ? formatDate(shop.preorderReady) : 'Dimaklumkan peniaga'

  return (
    <div className="bk-shop" lang="ms">
      <title>{`Tempahan ${order.orderNumber} | ${shopName}`}</title>
      <link rel="icon" href={ketupat} type="image/svg+xml" />
      {shop && storefront ? (
        <ShopHeader
          shop={shop}
          cartCount={0}
          subtotalSen={null}
          canOrder={storefront.canOrder}
          goHome={() => navigate(basePath)}
        />
      ) : (
        <header className="bk-shop-header">
          <div className="bk-shop-container bk-shop-header-inner">
            <Link to={basePath} className="bk-shop-brand" style={{ textDecoration: 'none' }}>
              <span className="bk-shop-brand-frame">
                <img className="bk-shop-brand-logo is-mark" src={ketupat} width={40} height={40} alt="" />
              </span>
              <span className="bk-shop-brand-name">{shopName}</span>
            </Link>
          </div>
        </header>
      )}

      <main>
        <section className="bk-shop-done">
          <div className="bk-shop-container bk-shop-done-inner">
            <ol className="bk-shop-steps" aria-label="Langkah tempahan" style={{ justifyContent: 'center' }}>
              <li className="is-done"><span className="bk-shop-step-num">1</span>Pilih Kuih</li>
              <li className="is-done"><span className="bk-shop-step-num">2</span>Maklumat &amp; Serahan</li>
              <li className="is-active" aria-current="step"><span className="bk-shop-step-num">3</span>Selesai</li>
            </ol>

            <div className="bk-shop-done-head">
              <span className="bk-shop-done-check" aria-hidden="true">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12 4.5 4.5L19 7" />
                </svg>
              </span>
              <p className="bk-shop-eyebrow">Tempahan diterima</p>
              <h1 className="bk-shop-title is-small">Terima kasih</h1>
              <p className="bk-shop-done-lead">
                Peniaga akan menyemak tempahan anda dan menghubungi anda semula untuk pengesahan.
              </p>
            </div>

            <div className="bk-shop-done-card">
              <div className="bk-shop-done-order">
                <p className="bk-shop-label">No. tempahan</p>
                <p className="bk-shop-done-number">{order.orderNumber}</p>
              </div>

              <div>
                <p className="bk-shop-label" style={{ marginBottom: 8 }}>Pautan tracking tempahan</p>
                <div className="bk-shop-done-link">
                  <code>{trackingUrl}</code>
                  <button
                    type="button"
                    className={`bk-shop-copy${copied ? ' is-copied' : ''}`}
                    onClick={() => {
                      void navigator.clipboard?.writeText(trackingUrl)
                      setCopied(true)
                    }}
                  >
                    {copied ? 'Disalin' : 'Salin'}
                  </button>
                </div>
                <p className="bk-shop-help">Simpan pautan ini untuk menyemak status bayaran dan tempahan.</p>
              </div>
            </div>

            {pendingPayment && paymentProofSuccess ? (
              <p className="bk-shop-success-box" role="status">{paymentProofSuccess}</p>
            ) : pendingPayment ? (
              <p className="bk-shop-success-box" role="status">
                Bukti bayaran anda telah diterima dan sedang menunggu semakan peniaga.
              </p>
            ) : null}

            {canPay ? (
              <div className="bk-shop-done-card">
                <div className="bk-shop-done-pay-head">
                  <h2 className="bk-shop-h3">Bayar &amp; hantar resit</h2>
                  <p className="bk-shop-help" style={{ marginTop: 4 }}>
                    Buat pindahan terus kepada peniaga, kemudian muat naik resit di bawah.
                  </p>
                </div>
                {bankInfo || qrUrl ? (
                  <div className="bk-shop-bank">
                    <p className="bk-shop-label">Maklumat bayaran kedai</p>
                    <div className="bk-shop-bank-layout" style={{ flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                      {qrUrl ? (
                        <div className="bk-shop-qr is-large">
                          <img src={qrUrl} width={220} height={220} alt="DuitNow QR kedai" decoding="async" />
                        </div>
                      ) : null}
                      {bankInfo ? <p className="bk-shop-bank-info" style={{ flex: 'none', width: '100%' }}>{bankInfo}</p> : null}
                    </div>
                  </div>
                ) : null}
                {installmentSteps.length > 1 ? (
                  <div className="bk-shop-pay-schedule">
                    <p className="bk-shop-label">{`Jadual bayaran kedai (${installmentSteps.length} kali)`}</p>
                    <div className="bk-shop-pay-steps">
                      {installmentSteps.map((step) => (
                        <div className={`bk-shop-pay-step${step.isPaid ? ' is-paid' : ''}`} key={step.number}>
                          <span>{`Bayaran ${step.number}`}</span>
                          <small>{`${step.percent}%`}</small>
                          <strong>{formatRM(step.amountSen)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="bk-shop-field">
                  <span className="bk-shop-label">
                    {paymentOptions.length > 1 ? 'Pilih jumlah bayaran sekarang' : 'Jumlah bayaran'}
                  </span>
                  {paymentOptions.length > 1 ? (
                    <div className="bk-shop-radios" role="radiogroup" aria-label="Pilih jumlah bayaran">
                      {paymentOptions.map((option) => {
                        const selected = activeOption?.amountSen === option.amountSen
                        return (
                          <label
                            className={`bk-shop-radio${selected ? ' is-selected' : ''}`}
                            key={option.amountSen}
                          >
                            <input
                              type="radio"
                              name="done-payment-option"
                              checked={selected}
                              onChange={() => setSelectedPayAmountSen(option.amountSen)}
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
                  <p className="bk-shop-help" style={{ marginTop: 0 }}>
                    {`Baki belum dibayar: ${formatRM(outstandingSen)}.`}
                  </p>
                </div>
                <button
                  type="button"
                  className="bk-shop-btn is-block"
                  disabled={uploadingProof || !activeOption}
                  onClick={() => {
                    setPaymentProofError('')
                    setPaymentProofSuccess('')
                    proofInputRef.current?.click()
                  }}
                >
                  {uploadingProof
                    ? 'Memuat naik…'
                    : activeOption
                      ? `Muat naik resit · ${formatRM(activeOption.amountSen)}`
                      : 'Muat naik resit bayaran'}
                </button>
                <input
                  ref={proofInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  style={{ display: 'none' }}
                  onChange={(event) => {
                    void handleProofUpload(event.target.files?.[0])
                    event.target.value = ''
                  }}
                />
                {paymentProofError ? <p className="bk-shop-error" role="alert">{paymentProofError}</p> : null}
              </div>
            ) : null}

            <div className="bk-shop-done-actions">
              <Link className="bk-shop-btn" to={`/track/${encodeURIComponent(token)}`}>Semak status</Link>
              <Link className="bk-shop-btn is-ghost" to={basePath}>Kembali ke senarai kuih</Link>
            </div>
          </div>
        </section>
      </main>

      {shop && storefront ? (
        <ShopFooter
          shop={shop}
          canOrder={storefront.canOrder}
          statusLabel={statusLabel}
          closeAtLabel={closeAtLabel}
          hasPreorderProducts={hasPreorderProducts}
          openPreorderCount={openPreorderCount}
          totalProducts={storefront.products.length}
          preorderCloseSummary={preorderCloseSummary}
          preorderReadySummary={preorderReadySummary}
        />
      ) : null}
    </div>
  )
}
