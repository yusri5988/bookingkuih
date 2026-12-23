import { allowedFulfillmentMethods, FULFILLMENT_METHODS, fulfillmentFeeSen } from '../../../../helpers/fulfillment'
import { preorderOpen, productOpenForOrder, productVisibleInStorefront, SALE_TYPE_LABELS } from '../../../../helpers/sales'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ApiErrorException,
  FULFILLMENT_LABELS,
  PAYMENT_METHOD_LABELS,
  api,
  formatDate,
  formatRM,
  normalizePaymentInstallments,
  type FulfillmentMethod,
  type PaymentMethod,
  type PublicOrderResource,
  type StorefrontResource,
} from '../../lib/api'
import { type CartLine, type Offer } from './ProductCard'
import { ShopHeader } from './ShopHeader'
import { ShopFooter } from './ShopFooter'
import { clearCart, loadCart, saveCart, shopBasePath } from './cart'
import ketupat from '../../assets/images/ketupat.svg'
import './storefront.css'

export default function Checkout() {
  const { slug = '' } = useParams()
  return <CheckoutPage key={slug} slug={slug} />
}

function CheckoutPage({ slug }: { slug: string }) {
  const navigate = useNavigate()
  const location = useLocation()
  const basePath = shopBasePath(slug, location.pathname)

  const [storefront, setStorefront] = useState<StorefrontResource | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [cart, setCart] = useState<Record<string, CartLine>>(() => loadCart(slug))
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    fulfillmentMethod: 'pickup' as FulfillmentMethod,
    deliveryAddress: '',
    paymentMethod: 'manual_transfer' as PaymentMethod,
    notes: '',
  })

  useEffect(() => {
    let cancelled = false
    api
      .getStorefront(slug)
      .then((data) => {
        if (cancelled) return
        setStorefront(data)
        const availableIds = new Set(
          data.products
            .filter(({ product }) => productOpenForOrder(product, data.shop))
            .map(({ productId }) => String(productId)),
        )
        setCart((current) => {
          const filtered = Object.fromEntries(
            Object.entries(current).filter(([id]) => availableIds.has(id)),
          )
          saveCart(slug, filtered)
          return filtered
        })
        const methods = data.shop.paymentMethods
        if (methods.length > 0) {
          setForm((prev) =>
            methods.includes(prev.paymentMethod)
              ? prev
              : { ...prev, paymentMethod: methods[0] as PaymentMethod },
          )
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setLoadError(err instanceof ApiErrorException ? err.message : 'Kedai tidak ditemui.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [slug])

  const products = useMemo(() => storefront?.products ?? [], [storefront])

  const offers = useMemo(() => {
    const map = new Map<string, Offer>()
    for (const item of products) {
      if (!productVisibleInStorefront(item.product)) continue
      const key = String(item.productId)
      map.set(key, { key, item, price: item.priceSen, line: cart[key] })
    }
    return map
  }, [products, cart])

  const cartLines = useMemo(
    () =>
      Object.entries(cart).flatMap(([key, line]) => {
        const offer = offers.get(key)
        if (!offer) return []
        return [{ offer, line, unitPrice: offer.price }]
      }),
    [cart, offers],
  )

  const invalidSelection = useMemo(
    () =>
      storefront
        ? cartLines.some(({ offer }) => !productOpenForOrder(offer.item.product, storefront.shop))
        : false,
    [storefront, cartLines],
  )

  const allowedMethods = useMemo(
    () => allowedFulfillmentMethods(cartLines.map(({ offer }) => offer.item.product)),
    [cartLines],
  )

  const effectiveFulfillmentMethod: FulfillmentMethod = allowedMethods.includes(form.fulfillmentMethod)
    ? form.fulfillmentMethod
    : (allowedMethods[0] ?? form.fulfillmentMethod)

  const deliveryCoverageAreas = useMemo(
    () => [
      ...new Set(
        cartLines
          .map(({ offer }) => offer.item.product)
          .filter((product) => product.deliveryEnabled && product.deliveryAreas)
          .map((product) => product.deliveryAreas!.trim()),
      ),
    ],
    [cartLines],
  )

  const subtotalSen = useMemo(
    () => cartLines.reduce((sum, { line, unitPrice }) => sum + unitPrice * line.quantity, 0),
    [cartLines],
  )
  const deliveryFeeSen = !storefront ? 0 : fulfillmentFeeSen(storefront.shop, effectiveFulfillmentMethod)
  const totalSen = subtotalSen + deliveryFeeSen
  const cartCount = useMemo(
    () => cartLines.reduce((sum, { line }) => sum + line.quantity, 0),
    [cartLines],
  )

  async function handleConfirm(event: FormEvent) {
    event.preventDefault()
    if (!storefront) return
    setError('')
    setSubmitting(true)
    try {
      const created = await api.createPublicOrder(slug, {
        customerName: form.customerName.trim(),
        customerPhone: form.customerPhone.trim(),
        customerEmail: form.customerEmail.trim() || null,
        fulfillmentMethod: effectiveFulfillmentMethod,
        deliveryAddress: effectiveFulfillmentMethod !== 'pickup' ? form.deliveryAddress.trim() : null,
        paymentMethod: form.paymentMethod,
        notes: form.notes.trim() || null,
        items: cartLines.map(({ offer, line }) => ({
          productId: offer.item.productId,
          quantity: line.quantity,
        })),
      })
      const { shopId: _s, notes: _n, source: _src, customerEmail: _e, ...publicFields } = created.order
      const initialOrder: PublicOrderResource = {
        ...publicFields,
        paymentDetails: {
          shopName: storefront.shop.name,
          whatsappPhone: storefront.shop.whatsappPhone,
          bankInfo: storefront.shop.bankInfo,
          duitnowQrUrl: storefront.shop.duitnowQrUrl,
          paymentInstallments: normalizePaymentInstallments(storefront.shop.paymentInstallments),
        },
      }
      setCart({})
      clearCart(slug)
      navigate(`${basePath}/order/${encodeURIComponent(created.trackingToken)}`, {
        replace: true,
        state: { initialOrder },
      })
    } catch (err) {
      if (err instanceof ApiErrorException) {
        const fields = err.errors ? Object.values(err.errors).flat().join(' ') : ''
        setError(fields || err.message)
      } else {
        setError('Order tidak dapat dibuat. Sila cuba lagi.')
      }
    } finally {
      setSubmitting(false)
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
        <main className="bk-shop-checkout">
          <div className="bk-shop-container">
            <div className="bk-shop-skel" style={{ width: 220, height: 32, marginBottom: 20 }} />
            <div className="bk-shop-skel" style={{ height: 320, borderRadius: 18 }} />
          </div>
        </main>
      </div>
    )
  }

  if (loadError || !storefront) {
    return (
      <div className="bk-shop" lang="ms">
        <main className="bk-shop-state">
          <img src={ketupat} width={44} height={48} alt="" />
          <p className="bk-shop-eyebrow">Pautan tidak sah</p>
          <h1 className="bk-shop-state-title">Kedai tidak ditemui</h1>
          <p className="bk-shop-state-text">{loadError || 'Pautan kedai ini mungkin tidak lagi aktif.'}</p>
        </main>
      </div>
    )
  }

  const { shop } = storefront
  const statusLabel = storefront.canOrder ? 'Tempahan dibuka' : 'Tempahan ditutup'
  const closeAtLabel = storefront.canOrder && shop.orderCloseAt
    ? new Date(shop.orderCloseAt).toLocaleString('ms-MY', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Kuala_Lumpur',
      })
    : null
  const hasPreorderProducts = shop.saleType === 'preorder'
  const openPreorderCount = storefront.canOrder && preorderOpen(shop) ? products.length : 0
  const preorderCloseSummary = shop.preorderClose
    ? formatDate(shop.preorderClose)
    : closeAtLabel ?? 'Mengikut jadual kedai'
  const preorderReadySummary = shop.preorderReady ? formatDate(shop.preorderReady) : 'Dimaklumkan peniaga'

  return (
    <div className="bk-shop" lang="ms">
      <title>{`Sahkan Tempahan | ${shop.name}`}</title>
      <link rel="icon" href={ketupat} type="image/svg+xml" />
      <ShopHeader
        shop={shop}
        cartCount={cartCount}
        subtotalSen={null}
        canOrder={storefront.canOrder}
        goHome={() => navigate(basePath)}
      />

      <main>
        {!storefront.canOrder ? (
          <div className="bk-shop-container">
            <p className="bk-shop-notice">Tempahan sedang ditutup buat masa ini. Hubungi peniaga atau cuba semula kemudian.</p>
          </div>
        ) : null}

        {cartLines.length === 0 ? (
          <section className="bk-shop-done">
            <div className="bk-shop-container bk-shop-done-inner">
              <div className="bk-shop-done-card" style={{ textAlign: 'center', justifyItems: 'center' }}>
                <img src={ketupat} width={40} height={44} alt="" />
                <h1 className="bk-shop-title is-small">Troli anda kosong</h1>
                <p className="bk-shop-done-lead">
                  Sila pilih kuih raya pilihan anda terlebih dahulu sebelum meneruskan ke checkout.
                </p>
                <Link className="bk-shop-btn" to={basePath}>
                  Pilih kuih sekarang
                </Link>
              </div>
            </div>
          </section>
        ) : (
          <form className="bk-shop-checkout" onSubmit={handleConfirm}>
            <div className="bk-shop-container">
              <div className="bk-shop-checkout-top">
                <Link className="bk-shop-back" to={basePath}>
                  ← Kembali ke senarai kuih
                </Link>
                <ol className="bk-shop-steps" aria-label="Langkah tempahan">
                  <li className="is-done">
                    <Link to={basePath} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'inherit', textDecoration: 'none' }}>
                      <span className="bk-shop-step-num">1</span>Pilih Kuih
                    </Link>
                  </li>
                  <li className="is-active" aria-current="step"><span className="bk-shop-step-num">2</span>Maklumat &amp; Serahan</li>
                  <li><span className="bk-shop-step-num">3</span>Selesai</li>
                </ol>
              </div>
              <h1 className="bk-shop-title is-small">Sahkan tempahan</h1>
              <p className="bk-shop-checkout-lead">Lengkapkan maklumat anda untuk menghantar tempahan kepada peniaga.</p>

              {error ? <p className="bk-shop-error" role="alert">{error}</p> : null}

              <div className="bk-shop-checkout-grid">
                <div className="bk-shop-fieldset-stack">
                  <section className="bk-shop-fieldset">
                    <h2 className="bk-shop-h3">Maklumat anda</h2>
                    <div className="bk-shop-fields">
                      <div className="bk-shop-field">
                        <label className="bk-shop-label" htmlFor="co-name">Nama penuh</label>
                        <input id="co-name" className="bk-shop-input" value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} required />
                      </div>
                      <div className="bk-shop-field">
                        <label className="bk-shop-label" htmlFor="co-phone">Nombor telefon (WhatsApp)</label>
                        <input id="co-phone" type="tel" className="bk-shop-input" value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} required />
                      </div>
                      <div className="bk-shop-field is-full">
                        <label className="bk-shop-label" htmlFor="co-email">Email (pilihan)</label>
                        <input id="co-email" type="email" className="bk-shop-input" value={form.customerEmail} onChange={(e) => setForm({ ...form, customerEmail: e.target.value })} />
                      </div>
                      <div className="bk-shop-field is-full">
                        <label className="bk-shop-label" htmlFor="co-notes">Nota untuk peniaga (pilihan)</label>
                        <textarea id="co-notes" className="bk-shop-textarea" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                      </div>
                    </div>
                  </section>

                  <section className="bk-shop-fieldset">
                    <h2 className="bk-shop-h3">Cara penerimaan</h2>
                    {allowedMethods.length === 0 ? (
                      <p className="bk-shop-error" role="alert" style={{ marginBottom: 14 }}>
                        Produk dalam troli anda tidak mempunyai cara penerimaan yang sama. Sila asingkan tempahan atau buang salah satu produk.
                      </p>
                    ) : null}
                    <div className="bk-shop-radios">
                      {FULFILLMENT_METHODS.map((method) => {
                        const supported = allowedMethods.includes(method)
                        const feeSen = fulfillmentFeeSen(shop, method)
                        return (
                          <label
                            className={`bk-shop-radio${effectiveFulfillmentMethod === method && supported ? ' is-selected' : ''}${!supported ? ' is-disabled' : ''}`}
                            key={method}
                          >
                            <input
                              type="radio"
                              name="fulfillment"
                              disabled={!supported}
                              checked={effectiveFulfillmentMethod === method && supported}
                              onChange={() => setForm({ ...form, fulfillmentMethod: method })}
                            />
                            <span className="bk-shop-radio-text">
                              <span>{FULFILLMENT_LABELS[method]}</span>
                              {!supported ? (
                                <span className="bk-shop-radio-fee is-muted">Tidak tersedia</span>
                              ) : (
                                <span className="bk-shop-radio-fee">{feeSen > 0 ? formatRM(feeSen) : 'Percuma'}</span>
                              )}
                            </span>
                          </label>
                        )
                      })}
                    </div>

                    {effectiveFulfillmentMethod === 'pickup' ? (
                      shop.address ? (
                        <p className="bk-shop-inset-note">
                          <strong>Tempat pengambilan:</strong> {shop.address}
                        </p>
                      ) : null
                    ) : (
                      <div className="bk-shop-field bk-shop-fields--spaced">
                        {effectiveFulfillmentMethod === 'cod' && deliveryCoverageAreas.length > 0 ? (
                          <p className="bk-shop-inset-note" style={{ marginTop: 0 }}>
                            <strong>Kawasan liputan delivery:</strong> {deliveryCoverageAreas.join(' / ')}
                          </p>
                        ) : null}
                        <label className="bk-shop-label" htmlFor="co-address">
                          {effectiveFulfillmentMethod === 'courier' ? 'Alamat penuh untuk postage' : 'Alamat penghantaran / kawasan'}
                        </label>
                        <textarea id="co-address" className="bk-shop-textarea" rows={3} value={form.deliveryAddress} onChange={(e) => setForm({ ...form, deliveryAddress: e.target.value })} required />
                      </div>
                    )}
                  </section>

                  <section className="bk-shop-fieldset">
                    <h2 className="bk-shop-h3">Kaedah pembayaran</h2>
                    <div className="bk-shop-radios">
                      {shop.paymentMethods.map((method) => (
                        <label className={`bk-shop-radio${form.paymentMethod === method ? ' is-selected' : ''}`} key={method}>
                          <input
                            type="radio"
                            name="payment"
                            checked={form.paymentMethod === method}
                            onChange={() => setForm({ ...form, paymentMethod: method as PaymentMethod })}
                          />
                          <span className="bk-shop-radio-text">
                            <span>{PAYMENT_METHOD_LABELS[method as PaymentMethod] ?? method}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                    {(form.paymentMethod === 'manual_transfer' || form.paymentMethod === 'duitnow_qr') &&
                    (shop.bankInfo || (form.paymentMethod === 'duitnow_qr' && shop.duitnowQrUrl)) ? (
                      <div className="bk-shop-bank">
                        <p className="bk-shop-label">Maklumat bayaran kedai</p>
                        <div className="bk-shop-bank-layout">
                          {form.paymentMethod === 'duitnow_qr' && shop.duitnowQrUrl ? (
                            <div className="bk-shop-qr">
                              <img src={shop.duitnowQrUrl} width={160} height={160} alt="DuitNow QR kedai" decoding="async" />
                            </div>
                          ) : null}
                          {shop.bankInfo ? <p className="bk-shop-bank-info">{shop.bankInfo}</p> : null}
                        </div>
                      </div>
                    ) : null}
                    <p className="bk-shop-help">
                      Selepas pengesahan, anda akan dibawa ke halaman pengesahan untuk menghantar bukti bayaran dan menyemak status tempahan.
                    </p>
                  </section>
                </div>

                <aside className="bk-shop-summary">
                  <div className="bk-shop-summary-head">
                    <h2 className="bk-shop-h3">Ringkasan tempahan</h2>
                    <span className="bk-shop-summary-badge">{cartCount} balang</span>
                  </div>
                  <div className="bk-shop-summary-items">
                    {cartLines.map(({ offer, line, unitPrice }) => {
                      const { item: found, key: id } = offer
                      return (
                        <div className="bk-shop-summary-item" key={id}>
                          <div>
                            <p>{found.product.name}</p>
                            <small>
                              {line.quantity} × {formatRM(unitPrice)} · {SALE_TYPE_LABELS[shop.saleType]}
                            </small>
                          </div>
                          <span>{formatRM(unitPrice * line.quantity)}</span>
                        </div>
                      )
                    })}
                  </div>
                  <div className="bk-shop-summary-rows">
                    <div>
                      <span>Subtotal</span>
                      <span>{formatRM(subtotalSen)}</span>
                    </div>
                    <div>
                      <span>{effectiveFulfillmentMethod === 'pickup' ? 'Pick Up' : `Caj ${FULFILLMENT_LABELS[effectiveFulfillmentMethod]}`}</span>
                      <span>{formatRM(deliveryFeeSen)}</span>
                    </div>
                    <div className="is-total">
                      <span>Jumlah</span>
                      <span>{formatRM(totalSen)}</span>
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="bk-shop-btn is-block"
                    disabled={submitting || invalidSelection || cartCount === 0 || allowedMethods.length === 0 || !storefront.canOrder}
                  >
                    {submitting ? 'Menghantar…' : `Sahkan tempahan · ${formatRM(totalSen)}`}
                  </button>
                  <p className="bk-shop-help is-center">
                    Tiada caj automatik. Bayaran diselesaikan terus dengan peniaga.
                  </p>
                </aside>
              </div>
            </div>
          </form>
        )}
      </main>

      <ShopFooter
        shop={shop}
        canOrder={storefront.canOrder}
        statusLabel={statusLabel}
        closeAtLabel={closeAtLabel}
        hasPreorderProducts={hasPreorderProducts}
        openPreorderCount={openPreorderCount}
        totalProducts={products.length}
        preorderCloseSummary={preorderCloseSummary}
        preorderReadySummary={preorderReadySummary}
      />
    </div>
  )
}
