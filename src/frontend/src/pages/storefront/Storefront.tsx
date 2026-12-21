import { allowedFulfillmentMethods, FULFILLMENT_METHODS, fulfillmentFeeSen } from '../../../../helpers/fulfillment'
import { preorderOpen, productOpenForOrder, productVisibleInStorefront, SALE_TYPE_LABELS, todayMalaysia, type SaleType } from '../../../../helpers/sales'
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ApiErrorException,
  FULFILLMENT_LABELS,
  PAYMENT_METHOD_LABELS,
  api,
  formatDate,
  formatRM,
  rmInputValue,
  senFromRMInput,
  type FulfillmentMethod,
  type PaymentMethod,
  type PublicOrderResource,
  type StorefrontResource,
} from '../../lib/api'
import { ProductCard, ProductImage, QuantityStepper, type CartLine, type Offer } from './ProductCard'
import { ShopHeader } from './ShopHeader'
import { ShopFooter } from './ShopFooter'
import village from '../../assets/images/malam-syawal.svg'
import ketupat from '../../assets/images/ketupat.svg'
import './storefront.css'

type View = 'shop' | 'checkout' | 'done'

function cartKey(slug: string): string {
  return `bk_cart_v2_${slug}`
}

function loadCart(slug: string): Record<string, CartLine> {
  try {
    const raw = localStorage.getItem(cartKey(slug))
    if (!raw) return {}
    const parsed = JSON.parse(raw) as { items?: Record<string, { quantity?: number }> }
    const items: Record<string, CartLine> = {}
    for (const [key, value] of Object.entries(parsed.items ?? {})) {
      if (key.endsWith(':ready')) continue
      const id = key.endsWith(':preorder') ? key.slice(0, -':preorder'.length) : key
      if (/^\d+$/.test(id) && value && typeof value.quantity === 'number' && Number.isInteger(value.quantity) && value.quantity > 0) {
        items[id] = { quantity: value.quantity }
      }
    }
    return items
  } catch {
    return {}
  }
}

export default function Storefront() {
  const { slug = '' } = useParams()
  return <Shop key={slug} slug={slug} />
}

function Shop({ slug }: { slug: string }) {
  const [storefront, setStorefront] = useState<StorefrontResource | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('default')
  const [cart, setCart] = useState<Record<string, CartLine>>(() => loadCart(slug))
  const [view, setView] = useState<View>('shop')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState<{ orderNumber: string; trackingToken: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [doneOrder, setDoneOrder] = useState<PublicOrderResource | null>(null)
  const [paymentAmountRm, setPaymentAmountRm] = useState('')
  const [paymentProofError, setPaymentProofError] = useState('')
  const [paymentProofSuccess, setPaymentProofSuccess] = useState('')
  const [uploadingProof, setUploadingProof] = useState(false)
  const proofInputRef = useRef<HTMLInputElement>(null)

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
          data.products.filter(({ product }) => productOpenForOrder(product, data.shop)).map(({ productId }) => String(productId)),
        )
        setCart((current) => Object.fromEntries(Object.entries(current).filter(([id]) => availableIds.has(id))))
        const methods = data.shop.paymentMethods
        if (methods.length > 0) {
          setForm((prev) => (methods.includes(prev.paymentMethod) ? prev : { ...prev, paymentMethod: methods[0] as PaymentMethod }))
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

  useEffect(() => {
    localStorage.setItem(cartKey(slug), JSON.stringify({ items: cart }))
  }, [cart, slug])

  const deferredSearch = useDeferredValue(search)
  const products = useMemo(() => storefront?.products ?? [], [storefront])
  const saleType: SaleType = storefront?.shop.saleType ?? 'preorder'
  const isPreorderShop = saleType === 'preorder'
  const query = deferredSearch.trim().toLowerCase()

  const visibleProducts = useMemo(() => {
    const filtered = products.filter(({ product }) =>
      `${product.name} ${product.description ?? ''}`.toLowerCase().includes(query),
    )
    if (sort === 'low') return [...filtered].sort((a, b) => a.priceSen - b.priceSen)
    if (sort === 'high') return [...filtered].sort((a, b) => b.priceSen - a.priceSen)
    if (sort === 'name') return [...filtered].sort((a, b) => a.product.name.localeCompare(b.product.name, 'ms'))
    return filtered
  }, [products, query, sort])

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

  const earliest = useMemo(() => {
    const today = todayMalaysia()
    return isPreorderShop && storefront?.shop.preorderReady && storefront.shop.preorderReady > today
      ? storefront.shop.preorderReady
      : today
  }, [isPreorderShop, storefront])

  const invalidSelection = useMemo(
    () => (storefront ? cartLines.some(({ offer }) => !productOpenForOrder(offer.item.product, storefront.shop)) : false),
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

  const shopFulfillmentSummary = useMemo(() => {
    const available = allowedFulfillmentMethods(products.map((p) => p.product))
    const list = available.length > 0 ? available : FULFILLMENT_METHODS
    return list.map((method) => FULFILLMENT_LABELS[method]).join(' · ')
  }, [products])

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

  const setQuantity = useCallback((key: string, quantity: number) => {
    setCart((prev) => {
      const next = { ...prev }
      if (quantity <= 0) delete next[key]
      else next[key] = { quantity }
      return next
    })
  }, [])

  const resetTools = useCallback(() => {
    setSearch('')
    setSort('default')
  }, [])

  const openShopSection = useCallback(() => {
    setView('shop')
    setError('')
    window.scrollTo({ top: 0 })
  }, [])

  const goToMenu = useCallback(() => {
    setView('shop')
    setError('')
    requestAnimationFrame(() => {
      const menu = document.getElementById('menu')
      menu?.focus({ preventScroll: true })
      menu?.scrollIntoView()
    })
  }, [])

  const openCheckout = useCallback(() => {
    setView('checkout')
    setError('')
    window.scrollTo({ top: 0 })
  }, [])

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
      const initialDoneOrder: PublicOrderResource = {
        ...publicFields,
        paymentDetails: {
          shopName: storefront.shop.name,
          whatsappPhone: storefront.shop.whatsappPhone,
          bankInfo: storefront.shop.bankInfo,
          duitnowQrUrl: storefront.shop.duitnowQrUrl,
        },
      }
      setDone({ orderNumber: created.order.orderNumber, trackingToken: created.trackingToken })
      setDoneOrder(initialDoneOrder)
      setPaymentAmountRm(rmInputValue(Math.max(0, initialDoneOrder.totalSen - initialDoneOrder.amountPaidSen)))
      setPaymentProofError('')
      setPaymentProofSuccess('')
      setCopied(false)
      setCart({})
      localStorage.removeItem(cartKey(slug))
      setView('done')
      window.scrollTo({ top: 0 })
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

  async function handleDoneProofUpload(file: File | undefined) {
    if (!file || !done || !doneOrder) return
    const outstandingSen = Math.max(0, doneOrder.totalSen - doneOrder.amountPaidSen)
    const amountSen = senFromRMInput(paymentAmountRm)
    if (amountSen === null || amountSen <= 0) {
      setPaymentProofError('Sila masukkan jumlah bayaran yang sah.')
      return
    }
    if (amountSen > outstandingSen) {
      setPaymentProofError(`Jumlah bayaran tidak boleh melebihi baki ${formatRM(outstandingSen)}.`)
      return
    }
    const isPreorder = doneOrder.items.some((item) => item.saleType === 'preorder')
    if (!isPreorder && amountSen !== outstandingSen) {
      setPaymentProofError('Tempahan ready stock mesti dibayar penuh.')
      return
    }

    setUploadingProof(true)
    setPaymentProofError('')
    setPaymentProofSuccess('')
    try {
      const uploaded = await api.uploadPaymentProof(file)
      const updated = await api.submitPaymentProof(done.trackingToken, uploaded.url, amountSen)
      setDoneOrder(updated)
      setPaymentAmountRm(rmInputValue(Math.max(0, updated.totalSen - updated.amountPaidSen)))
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
        <div className="bk-shop-skel-hero" />
        <main className="bk-shop-skel-menu">
          <div className="bk-shop-container">
            <div className="bk-shop-skel" style={{ width: 220, height: 32 }} />
            <div className="bk-shop-skel-grid">
              <div className="bk-shop-skel bk-shop-skel-card" />
              <div className="bk-shop-skel bk-shop-skel-card" />
            </div>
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
          <p className="bk-shop-state-text">Semak semula pautan yang anda terima daripada peniaga.</p>
        </main>
      </div>
    )
  }

  const { shop } = storefront
  const trackingUrl = done ? `${window.location.origin}/track/${done.trackingToken}` : ''
  const doneOutstandingSen = doneOrder ? Math.max(0, doneOrder.totalSen - doneOrder.amountPaidSen) : 0
  const doneIsPreorder = doneOrder?.items.some((item) => item.saleType === 'preorder') ?? false
  const doneManualMethod = doneOrder?.paymentMethod === 'manual_transfer' || doneOrder?.paymentMethod === 'duitnow_qr'
  const donePendingPayment = doneOrder?.payments.some((payment) => payment.status === 'pending_review') ?? false
  const doneCanPay = Boolean(
    doneOrder
    && doneManualMethod
    && doneOutstandingSen > 0
    && doneOrder.paymentStatus !== 'refunded'
    && doneOrder.orderStatus !== 'cancelled'
    && !donePendingPayment,
  )
  const doneBankInfo = doneOrder?.paymentDetails?.bankInfo ?? shop.bankInfo
  const doneQrUrl = doneOrder?.paymentDetails?.duitnowQrUrl ?? shop.duitnowQrUrl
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
  const showMobileBar = view === 'shop' && cartCount > 0

  return (
    <div className={`bk-shop${showMobileBar ? ' has-mobile-bar' : ''}`} lang="ms">
      <title>{`${shop.name} | Tempahan Kuih Raya`}</title>
      <link rel="icon" href={ketupat} type="image/svg+xml" />
      <ShopHeader
        shop={shop}
        cartCount={cartCount}
        subtotalSen={view === 'shop' && cartCount > 0 ? subtotalSen : null}
        canOrder={storefront.canOrder}
        goHome={openShopSection}
      />

      <main>
        {!storefront.canOrder ? (
          <div className="bk-shop-container">
            <p className="bk-shop-notice">Tempahan sedang ditutup buat masa ini. Hubungi peniaga atau cuba semula kemudian.</p>
          </div>
        ) : null}

        {view === 'shop' ? (
          <>
            <section className="bk-shop-hero">
              <img
                className="bk-shop-scene"
                src={village}
                width={1020}
                height={490}
                alt=""
                fetchPriority="high"
                decoding="sync"
              />
              <div className="bk-shop-container bk-shop-hero-inner">
                <div className="bk-shop-hero-copy">
                  <p className="bk-shop-eyebrow">Salam Aidilfitri</p>
                  <h1 className="bk-shop-title">Manisnya Raya,<br /><em>Meriahnya Syawal</em></h1>
                  <p className="bk-shop-hero-lead">Pilih kuih raya kegemaran untuk dikongsi bersama keluarga dan tetamu.</p>
                  <div className="bk-shop-hero-actions">
                    <a className="bk-shop-btn" href="#menu">
                      Pilih Kuih
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M5 12h14m-6-6 6 6-6 6" />
                      </svg>
                    </a>
                  </div>
                  <ul className="bk-shop-trust-strip" aria-label="Ringkasan kedai">
                    <li className="bk-shop-trust-chip">
                      {isPreorderShop
                        ? `Pre-Order · Siap ${preorderReadySummary}`
                        : 'Ready Stock · Sedia hari ini'}
                    </li>
                    {isPreorderShop && shop.preorderClose ? (
                      <li className="bk-shop-trust-chip">{`Tutup ${preorderCloseSummary}`}</li>
                    ) : null}
                    <li className="bk-shop-trust-chip">{shopFulfillmentSummary}</li>
                  </ul>
                </div>
              </div>
            </section>

            <section className="bk-shop-menu" id="menu" tabIndex={-1} aria-labelledby="menu-title">
              <div className="bk-shop-container">
                <div className="bk-shop-menu-head">
                  <div>
                    <h2 className="bk-shop-h2" id="menu-title">Pilihan Kuih Raya</h2>
                    <p className="bk-shop-status">
                      <span className={`bk-shop-dot ${storefront.canOrder ? 'is-open' : 'is-closed'}`} aria-hidden="true" />
                      {statusLabel}
                      {closeAtLabel ? ` hingga ${closeAtLabel}` : null}
                    </p>
                  </div>
                  {products.length > 0 ? (
                    <div className="bk-shop-tools">
                      <div className="bk-shop-search-wrap">
                        <label className="bk-shop-tools-label" htmlFor="menu-search">Cari kuih</label>
                        <div className="bk-shop-search">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
                            <circle cx="10.5" cy="10.5" r="7" />
                            <path d="m16 16 4.5 4.5" />
                          </svg>
                          <input
                            id="menu-search"
                            type="search"
                            placeholder="Contoh: tart, kek, biskut"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                          />
                          {search ? (
                            <button
                              type="button"
                              className="bk-shop-search-clear"
                              onClick={() => setSearch('')}
                              aria-label="Kosongkan carian"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                                <path d="M6 6l12 12M18 6 6 18" />
                              </svg>
                            </button>
                          ) : null}
                        </div>
                      </div>
                      {products.length > 1 ? (
                        <div className="bk-shop-sort-wrap">
                          <label className="bk-shop-tools-label" htmlFor="menu-sort">Susun ikut</label>
                          <div className="bk-shop-sort-control">
                            <select
                              id="menu-sort"
                              className="bk-shop-select"
                              value={sort}
                              onChange={(e) => setSort(e.target.value)}
                            >
                              <option value="default">Pilihan kami</option>
                              <option value="low">Harga: Rendah → Tinggi</option>
                              <option value="high">Harga: Tinggi → Rendah</option>
                              <option value="name">Nama: A → Z</option>
                            </select>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="m6 9 6 6 6-6" />
                            </svg>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {products.length > 0 ? (
                  <div className="bk-shop-results">
                    <p className="bk-shop-result-count" role="status" aria-live="polite">
                      {query
                        ? `${visibleProducts.length} daripada ${products.length} kuih sepadan`
                        : `${products.length} kuih tersedia`}
                    </p>
                    {(search || sort !== 'default') ? (
                      <button type="button" className="bk-shop-reset" onClick={resetTools}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                          <path d="M6 6l12 12M18 6 6 18" />
                        </svg>
                        Set semula
                      </button>
                    ) : null}
                  </div>
                ) : null}

                <div className="bk-shop-catalogue">
                  {visibleProducts.length === 0 ? (
                    <div className="bk-shop-empty" role="status">
                      {products.length ? (
                        <>
                          <p>Tiada kuih yang sepadan dengan carian anda.</p>
                          <button className="bk-shop-btn is-ghost" type="button" onClick={resetTools}>Lihat semua kuih</button>
                        </>
                      ) : (
                        'Tiada produk tersedia buat masa ini.'
                      )}
                    </div>
                  ) : (
                    <section className="bk-shop-section" aria-labelledby={isPreorderShop ? 'section-preorder' : 'section-readystock'}>
                      <div className="bk-shop-section-head">
                        <div>
                          <h3 className="bk-shop-section-title" id={isPreorderShop ? 'section-preorder' : 'section-readystock'}>
                            {SALE_TYPE_LABELS[saleType]}
                          </h3>
                          <p className="bk-shop-section-desc">
                            {isPreorderShop
                              ? 'Tempahan awal — semua kuih disiapkan mengikut tarikh siap yang ditetapkan.'
                              : 'Stok sedia ada — boleh diambil atau dihantar seawal hari ini.'}
                          </p>
                        </div>
                        <span className="bk-shop-section-count">{visibleProducts.length} produk</span>
                      </div>
                      <div className="bk-shop-grid">
                        {visibleProducts.map((item, index) => {
                          const offer = offers.get(String(item.productId))
                          if (!offer) return null
                          return (
                            <ProductCard
                              key={item.productId}
                              offer={offer}
                              canOrder={storefront.canOrder}
                              shop={shop}
                              setQuantity={setQuantity}
                              priority={index < 2}
                            />
                          )
                        })}
                      </div>
                    </section>
                  )}

                  {products.length > 0 ? (
                    <aside className="bk-shop-summary" id="ringkasan" tabIndex={-1} aria-labelledby="summary-title">
                      <div className="bk-shop-summary-head">
                        <h2 className="bk-shop-h3" id="summary-title">Ringkasan tempahan</h2>
                        <span className="bk-shop-summary-badge">{cartCount} balang</span>
                      </div>
                      {cartCount === 0 ? (
                        <p className="bk-shop-selection-empty">
                          {storefront.canOrder ? 'Tekan “+” pada kuih pilihan anda.' : 'Tempahan sedang ditutup.'}
                        </p>
                      ) : (
                        cartLines.map(({ offer, line, unitPrice }) => {
                          const { item, key: id } = offer
                          return (
                            <div className="bk-shop-line" key={id}>
                              <div className="bk-shop-line-media">
                                <ProductImage product={item.product} />
                              </div>
                              <div>
                                <p className="bk-shop-line-name">{item.product.name}</p>
                                <span className={`bk-shop-line-tag is-${shop.saleType}`}>
                                  {SALE_TYPE_LABELS[shop.saleType]}
                                </span>
                              </div>
                              <span className="bk-shop-line-price">{formatRM(unitPrice * line.quantity)}</span>
                              <div className="bk-shop-line-controls">
                                <QuantityStepper
                                  offer={offer}
                                  canOrder={storefront.canOrder}
                                  shop={shop}
                                  setQuantity={setQuantity}
                                  compact
                                />
                              </div>
                            </div>
                          )
                        })
                      )}
                      {cartCount > 0 ? (
                        <p className="bk-shop-summary-note">
                          {isPreorderShop
                            ? `Pre-Order — semua kuih diterima bersama. Tarikh paling awal ${earliest}.`
                            : 'Ready Stock — sedia untuk diambil atau dihantar seawal hari ini.'}
                        </p>
                      ) : null}
                      {invalidSelection ? (
                        <p className="bk-shop-error" role="alert">
                          Sebahagian produk tidak lagi tersedia atau tempahan sudah ditutup. Buang produk yang terlibat untuk meneruskan.
                        </p>
                      ) : null}
                      <div className="bk-shop-selection-total" aria-live="polite" aria-atomic="true">
                        <span>Subtotal</span>
                        <strong>{formatRM(subtotalSen)}</strong>
                      </div>
                      <button
                        type="button"
                        className="bk-shop-btn is-block"
                        disabled={invalidSelection || cartCount === 0 || !storefront.canOrder}
                        onClick={openCheckout}
                      >
                        Teruskan tempahan
                      </button>
                      <p className="bk-shop-help is-center">Caj penghantaran dikira selepas anda memilih cara penerimaan.</p>
                    </aside>
                  ) : null}
                </div>
              </div>
            </section>
          </>
        ) : null}

        {view === 'checkout' ? (
          <form className="bk-shop-checkout" onSubmit={handleConfirm}>
            <div className="bk-shop-container">
              <div className="bk-shop-checkout-top">
                <button type="button" className="bk-shop-back" onClick={goToMenu}>
                  ← Kembali ke senarai kuih
                </button>
                <ol className="bk-shop-steps" aria-label="Langkah tempahan">
                  <li className="is-done"><span className="bk-shop-step-num">1</span>Pilih Kuih</li>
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
                      Selepas pengesahan, anda akan menerima pautan untuk menyemak status tempahan dan menghantar bukti bayaran jika perlu.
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
                    disabled={submitting || invalidSelection || cartCount === 0 || allowedMethods.length === 0}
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
        ) : null}

        {view === 'done' && done ? (
          <section className="bk-shop-done">
            <div className="bk-shop-container bk-shop-done-inner">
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
                  <p className="bk-shop-done-number">{done.orderNumber}</p>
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

              {doneCanPay ? (
                <div className="bk-shop-done-card">
                  <div className="bk-shop-done-pay-head">
                    <h2 className="bk-shop-h3">Bayar &amp; hantar resit</h2>
                    <p className="bk-shop-help" style={{ marginTop: 4 }}>
                      Buat pindahan terus kepada peniaga, kemudian muat naik resit di bawah.
                    </p>
                  </div>
                  {doneBankInfo || doneQrUrl ? (
                    <div className="bk-shop-bank">
                      <p className="bk-shop-label">Maklumat bayaran kedai</p>
                      <div className="bk-shop-bank-layout" style={{ flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                        {doneQrUrl ? (
                          <div className="bk-shop-qr is-large">
                            <img src={doneQrUrl} width={220} height={220} alt="DuitNow QR kedai" decoding="async" />
                          </div>
                        ) : null}
                        {doneBankInfo ? <p className="bk-shop-bank-info" style={{ flex: 'none', width: '100%' }}>{doneBankInfo}</p> : null}
                      </div>
                    </div>
                  ) : null}
                  <div className="bk-shop-field">
                    <label className="bk-shop-label" htmlFor="done-amount">Jumlah bayaran (RM)</label>
                    <div className={`bk-shop-rm-input${!doneIsPreorder ? ' is-readonly' : ''}`}>
                      <span className="bk-shop-rm-prefix">RM</span>
                      <input
                        id="done-amount"
                        inputMode="decimal"
                        value={paymentAmountRm}
                        readOnly={!doneIsPreorder}
                        onChange={(event) => setPaymentAmountRm(event.target.value)}
                      />
                    </div>
                    <p className="bk-shop-help" style={{ marginTop: 0 }}>
                      {doneIsPreorder
                        ? `Baki belum dibayar: ${formatRM(doneOutstandingSen)}. Untuk deposit, masukkan jumlah deposit sahaja.`
                        : `Bayaran penuh: ${formatRM(doneOutstandingSen)}.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="bk-shop-btn is-block"
                    disabled={uploadingProof}
                    onClick={() => {
                      setPaymentProofError('')
                      setPaymentProofSuccess('')
                      proofInputRef.current?.click()
                    }}
                  >
                    {uploadingProof ? 'Memuat naik…' : 'Muat naik resit bayaran'}
                  </button>
                  <input
                    ref={proofInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: 'none' }}
                    onChange={(event) => {
                      void handleDoneProofUpload(event.target.files?.[0])
                      event.target.value = ''
                    }}
                  />
                  {paymentProofError ? <p className="bk-shop-error" role="alert">{paymentProofError}</p> : null}
                  {paymentProofSuccess ? <p className="bk-shop-success-box" role="status">{paymentProofSuccess}</p> : null}
                </div>
              ) : null}

              <div className="bk-shop-done-actions">
                <Link className="bk-shop-btn" to={`/track/${done.trackingToken}`}>Semak status</Link>
                <button type="button" className="bk-shop-btn is-ghost" onClick={goToMenu}>Kembali ke senarai kuih</button>
              </div>
            </div>
          </section>
        ) : null}
      </main>

      {showMobileBar ? (
        <div className="bk-shop-mobile-bar" role="region" aria-label="Ringkasan troli">
          <div className="bk-shop-mobile-bar-meta">
            <span>{cartCount} balang</span>
            <strong>{formatRM(subtotalSen)}</strong>
          </div>
          <button
            type="button"
            className="bk-shop-btn"
            disabled={invalidSelection || !storefront.canOrder}
            onClick={openCheckout}
          >
            Teruskan tempahan →
          </button>
        </div>
      ) : null}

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
