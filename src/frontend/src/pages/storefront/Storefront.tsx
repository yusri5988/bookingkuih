import { allowedFulfillmentMethods, FULFILLMENT_METHODS, fulfillmentFeeSen } from '../../../../helpers/fulfillment'
import { preorderOpen, productOpenForOrder, productVisibleInStorefront, SALE_TYPE_LABELS, todayMalaysia, type SaleType } from '../../../../helpers/sales'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ApiErrorException,
  FULFILLMENT_LABELS,
  PAYMENT_METHOD_LABELS,
  api,
  formatDate,
  formatRM,
  whatsappDigits,
  type FulfillmentMethod,
  type PaymentMethod,
  type StorefrontResource,
} from '../../lib/api'
import { ProductCard, ProductImage, QuantityStepper, type CartLine, type Offer } from './ProductCard'
import { ShopHeader } from './ShopHeader'
import ketupat from '../../assets/images/ketupat.svg'
import village from '../../assets/images/malam-syawal.svg'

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
      if (/^\d+$/.test(id) && value && typeof value.quantity === 'number' && Number.isInteger(value.quantity) && value.quantity > 0) items[id] = { quantity: value.quantity }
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
  const [sortOpen, setSortOpen] = useState(false)
  const [cart, setCart] = useState<Record<string, CartLine>>(() => loadCart(slug))
  const [view, setView] = useState<View>('shop')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState<{ orderNumber: string; trackingToken: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const [form, setForm] = useState({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    fulfillmentMethod: 'pickup' as FulfillmentMethod,
    pickupDate: '',
    pickupSlot: '',
    deliveryAddress: '',
    paymentMethod: 'manual_transfer' as PaymentMethod,
    notes: '',
  })

  useEffect(() => {
    api
      .getStorefront(slug)
      .then((data) => {
        setStorefront(data)
        const availableIds = new Set(
          data.products.filter(({ product }) => productOpenForOrder(product, data.shop)).map(({ productId }) => String(productId)),
        )
        setCart(current => Object.fromEntries(Object.entries(current).filter(([id]) => availableIds.has(id))))
        const methods = data.shop.paymentMethods
        if (methods.length > 0 && !methods.includes(form.paymentMethod)) {
          setForm((prev) => ({ ...prev, paymentMethod: methods[0] as PaymentMethod }))
        }
      })
      .catch((err: unknown) => {
        setLoadError(err instanceof ApiErrorException ? err.message : 'Kedai tidak ditemui.')
      })
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  useEffect(() => {
    localStorage.setItem(cartKey(slug), JSON.stringify({ items: cart }))
  }, [cart, slug])

  const products = storefront?.products ?? []
  const saleType: SaleType = storefront?.shop.saleType ?? 'preorder'
  const isPreorderShop = saleType === 'preorder'

  const query = search.trim().toLowerCase()
  const visibleProducts = products.filter(({ product }) =>
    `${product.name} ${product.description ?? ''}`.toLowerCase().includes(query),
  )
  if (sort === 'low') visibleProducts.sort((a, b) => a.priceSen - b.priceSen)
  if (sort === 'high') visibleProducts.sort((a, b) => b.priceSen - a.priceSen)
  if (sort === 'name') visibleProducts.sort((a, b) => a.product.name.localeCompare(b.product.name, 'ms'))

  const visibleCount = visibleProducts.length
  const sections = visibleProducts.length > 0 ? [
    {
      type: saleType,
      id: isPreorderShop ? 'section-preorder' : 'section-readystock',
      title: SALE_TYPE_LABELS[saleType],
      description: isPreorderShop
        ? 'Tempahan awal — semua kuih disiapkan mengikut tarikh siap yang ditetapkan.'
        : 'Stok sedia ada — boleh diambil atau dihantar seawal hari ini.',
      items: visibleProducts,
    },
  ] : []

  const offers = new Map<string, Offer>()
  for (const item of products) {
    const { product, productId } = item
    if (!productVisibleInStorefront(product)) continue
    const key = String(productId)
    const price = item.priceSen
    offers.set(key, { key, item, price, line: cart[key] })
  }

  const cartLines = Object.entries(cart).flatMap(([key, line]) => {
    const offer = offers.get(key)
    if (!offer) return []
    return [{ offer, line, unitPrice: offer.price }]
  })
  const earliest = isPreorderShop && storefront?.shop.preorderReady && storefront.shop.preorderReady > todayMalaysia()
    ? storefront.shop.preorderReady
    : todayMalaysia()
  const invalidSelection = storefront
    ? cartLines.some(({ offer }) => !productOpenForOrder(offer.item.product, storefront.shop))
    : false
  const allowedMethods = allowedFulfillmentMethods(cartLines.map(({ offer }) => offer.item.product))
  const effectiveFulfillmentMethod: FulfillmentMethod = allowedMethods.includes(form.fulfillmentMethod)
    ? form.fulfillmentMethod
    : (allowedMethods[0] ?? form.fulfillmentMethod)
  const deliveryCoverageAreas = [...new Set(
    cartLines
      .map(({ offer }) => offer.item.product)
      .filter((product) => product.deliveryEnabled && product.deliveryAreas)
      .map((product) => product.deliveryAreas!.trim()),
  )]
  const subtotalSen = cartLines.reduce((sum, { line, unitPrice }) => sum + unitPrice * line.quantity, 0)
  const deliveryFeeSen = !storefront ? 0 : fulfillmentFeeSen(storefront.shop, effectiveFulfillmentMethod)
  const totalSen = subtotalSen + deliveryFeeSen
  const cartCount = cartLines.reduce((sum, { line }) => sum + line.quantity, 0)

  function setQuantity(key: string, quantity: number) {
    setCart((prev) => {
      const next = { ...prev }
      if (quantity <= 0) delete next[key]
      else next[key] = { quantity }
      return next
    })
  }

  function resetTools() {
    setSearch('')
    setSort('default')
  }

  function openShopSection() {
    setView('shop')
    setError('')
    window.scrollTo({ top: 0 })
  }

  function goToMenu() {
    setView('shop')
    setError('')
    requestAnimationFrame(() => {
      const menu = document.getElementById('menu')
      menu?.focus({ preventScroll: true })
      menu?.scrollIntoView()
    })
  }

  function openCheckout() {
    setForm(prev => ({ ...prev, pickupDate: !prev.pickupDate || prev.pickupDate < earliest ? earliest : prev.pickupDate }))
    setView('checkout')
    setError('')
    window.scrollTo({ top: 0 })
  }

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
        pickupDate: form.pickupDate,
        pickupSlot: effectiveFulfillmentMethod === 'pickup' ? form.pickupSlot.trim() || null : null,
        paymentMethod: form.paymentMethod,
        notes: form.notes.trim() || null,
        items: cartLines.map(({ offer, line }) => ({
          productId: offer.item.productId,
          quantity: line.quantity,
        })),
      })
      setDone({ orderNumber: created.order.orderNumber, trackingToken: created.trackingToken })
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

  if (loading) {
    return (
      <div className="bk-shop">
        <div className="bk-shop-state" role="status">
          <img src={ketupat} width="48" alt="" />
          <p className="bk-shop-state-title">Memuatkan kedai</p>
        </div>
      </div>
    )
  }

  if (loadError || !storefront) {
    return (
      <div className="bk-shop">
        <div className="bk-shop-state">
          <p className="bk-shop-eyebrow">Pautan tidak sah</p>
          <h1 className="bk-shop-state-title">Kedai tidak ditemui</h1>
          <p className="bk-shop-state-text">{loadError || 'Pautan kedai ini mungkin tidak lagi aktif.'}</p>
          <p className="bk-shop-state-text">Semak semula pautan yang anda terima daripada peniaga.</p>
        </div>
      </div>
    )
  }

  const { shop } = storefront
  const trackingUrl = done ? `${window.location.origin}/track/${done.trackingToken}` : ''
  const whatsappHref = shop.whatsappPhone ? `https://wa.me/${whatsappDigits(shop.whatsappPhone)}` : null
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
      <title>{`${shop.name} | Tempahan Kuih Raya`}</title>
      <link rel="icon" href={ketupat} type="image/svg+xml" />
      <ShopHeader
        shop={shop}
        subtotalSen={view === 'shop' && cartCount > 0 ? subtotalSen : null}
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
                alt=""
                fetchPriority="high"
              />
              <div className="bk-shop-container bk-shop-hero-inner">
                <div className="bk-shop-hero-copy">
                  <p className="bk-shop-eyebrow">Salam Aidilfitri</p>
                  <h1 className="bk-shop-title">Manisnya Raya,<br /><em>Meriahnya Syawal</em></h1>
                  <p className="bk-shop-hero-lead">Pilih kuih raya kegemaran untuk dikongsi bersama keluarga dan tetamu.</p>
                  <a className="bk-shop-btn" href="#menu">
                    Pilih Kuih
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 12h16m-7-7 7 7-7 7" />
                    </svg>
                  </a>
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
                  {products.length > 0 && (
                    <div className="bk-shop-tools">
                      <div className="bk-shop-search-wrap">
                        <label className="bk-shop-tools-label" htmlFor="menu-search">Cari kuih</label>
                        <div className="bk-shop-search">
                          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                            <circle cx="10.5" cy="10.5" r="7.5" /><path d="m16 16 5 5" />
                          </svg>
                          <input
                            id="menu-search"
                            type="search"
                            placeholder="Contoh: tart, kek, biskut"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                          />
                          {search && (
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
                          )}
                          {products.length > 1 && (
                            <button
                              type="button"
                              className={`bk-shop-filter-btn${sortOpen || sort !== 'default' ? ' is-active' : ''}`}
                              onClick={() => setSortOpen((open) => !open)}
                              aria-controls="menu-sort-wrap"
                              aria-expanded={sortOpen}
                              aria-label={sortOpen ? 'Tutup pilihan susunan' : 'Buka pilihan susunan'}
                            >
                              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
                                <path d="M4 6h16M7 12h10M10 18h4" />
                              </svg>
                            </button>
                          )}
                        </div>
                      </div>
                      {products.length > 1 && sortOpen && (
                        <div className="bk-shop-sort-wrap" id="menu-sort-wrap">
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
                      )}
                    </div>
                  )}
                </div>

                {products.length > 0 && (
                  <div className="bk-shop-results">
                    <p className="bk-shop-result-count" role="status" aria-live="polite">
                      {query
                        ? `${visibleCount} daripada ${products.length} kuih sepadan`
                        : `${products.length} kuih tersedia`}
                    </p>
                    {(search || sort !== 'default') && (
                      <button
                        type="button"
                        className="bk-shop-reset"
                        onClick={resetTools}
                      >
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                          <path d="M6 6l12 12M18 6 6 18" />
                        </svg>
                        Set semula
                      </button>
                    )}
                  </div>
                )}

                <div className="bk-shop-catalogue">
                  {sections.length === 0 ? (
                    <div className="bk-shop-empty" role="status">
                      {products.length ? (
                        <>
                          <p>Tiada kuih yang sepadan dengan carian anda.</p>
                          <button className="bk-shop-btn is-ghost" type="button" onClick={resetTools}>Lihat semua kuih</button>
                        </>
                      ) : 'Tiada produk tersedia buat masa ini.'}
                    </div>
                  ) : (
                    <div className="bk-shop-sections">
                      {sections.map((section) => (
                        <section className="bk-shop-section" key={section.type} aria-labelledby={section.id}>
                          <div className="bk-shop-section-head">
                            <div>
                              <h3 className="bk-shop-section-title" id={section.id}>{section.title}</h3>
                              <p className="bk-shop-section-desc">{section.description}</p>
                            </div>
                            <span className="bk-shop-section-count">{section.items.length} produk</span>
                          </div>
                          <div className="bk-shop-grid">
                            {section.items.map((item) => {
                              const offer = offers.get(String(item.productId))
                              if (!offer) return null
                              return (
                                <ProductCard
                                  key={item.productId}
                                  offer={offer}
                                  canOrder={storefront.canOrder}
                                  shop={shop}
                                  setQuantity={setQuantity}
                                />
                              )
                            })}
                          </div>
                        </section>
                      ))}
                    </div>
                  )}

                  {products.length > 0 && (
                    <aside className="bk-shop-summary" id="ringkasan" tabIndex={-1} aria-labelledby="summary-title">
                      <h2 className="bk-shop-h3" id="summary-title">Ringkasan tempahan</h2>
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
                                <QuantityStepper offer={offer} canOrder={storefront.canOrder} shop={shop} setQuantity={setQuantity} />
                              </div>
                            </div>
                          )
                        })
                      )}
                      {cartCount > 0 && (
                        <p className="bk-shop-help">
                          {isPreorderShop
                            ? `Pre-Order — semua kuih diterima bersama. Tarikh paling awal ${earliest}.`
                            : 'Ready Stock — sedia untuk diambil atau dihantar seawal hari ini.'}
                        </p>
                      )}
                      {invalidSelection && <p className="bk-shop-error" role="alert">Sebahagian produk tidak lagi tersedia atau tempahan sudah ditutup. Buang produk yang terlibat untuk meneruskan.</p>}
                      <div className="bk-shop-selection-total" aria-live="polite" aria-atomic="true">
                        <span>{cartCount} balang</span>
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
                  )}
                </div>
              </div>
            </section>
          </>
        ) : null}

        {view === 'checkout' ? (
          <form className="bk-shop-checkout" onSubmit={handleConfirm}>
            <div className="bk-shop-container">
              <button type="button" className="bk-shop-back" onClick={goToMenu}>
                ← Kembali ke senarai kuih
              </button>
              <h1 className="bk-shop-title is-small">Sahkan tempahan</h1>
              <p className="bk-shop-checkout-lead">Lengkapkan maklumat anda untuk menghantar tempahan kepada peniaga.</p>

              {error ? <p className="bk-shop-error" role="alert">{error}</p> : null}

              <div className="bk-shop-checkout-grid">
                <div>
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
                      <p className="bk-shop-error" role="alert">
                        Produk dalam troli anda tidak mempunyai cara penerimaan yang sama. Sila asingkan tempahan atau buang salah satu produk.
                      </p>
                    ) : null}
                    <div className="bk-shop-radios">
                      {FULFILLMENT_METHODS.map((method) => {
                        const supported = allowedMethods.includes(method)
                        return (
                          <label
                            className={`bk-shop-radio ${effectiveFulfillmentMethod === method && supported ? 'is-selected' : ''}`}
                            key={method}
                            style={!supported ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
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
                                <small>Tidak tersedia untuk semua item troli</small>
                              ) : method !== 'pickup' ? (
                                <small>Caj {formatRM(fulfillmentFeeSen(shop, method))}</small>
                              ) : null}
                            </span>
                          </label>
                        )
                      })}
                    </div>

                    {effectiveFulfillmentMethod === 'pickup' ? (
                      <div className="bk-shop-fields bk-shop-fields--spaced">
                        {shop.address && <p className="bk-shop-field is-full">Tempat pengambilan: {shop.address}</p>}
                        <div className="bk-shop-field">
                          <label className="bk-shop-label" htmlFor="co-pickupdate">Tarikh pengambilan</label>
                          <input id="co-pickupdate" type="date" className="bk-shop-input" value={form.pickupDate} min={earliest} onChange={(e) => setForm({ ...form, pickupDate: e.target.value })} required />
                        </div>
                        <div className="bk-shop-field">
                          <label className="bk-shop-label" htmlFor="co-slot">Masa pengambilan (pilihan)</label>
                          <input id="co-slot" className="bk-shop-input" placeholder="Contoh: 10:00 pagi – 12:00 tgh" list="pickup-slots" value={form.pickupSlot} onChange={(e) => setForm({ ...form, pickupSlot: e.target.value })} />
                          <datalist id="pickup-slots">
                            <option value="9:00 pagi – 12:00 tengah hari" />
                            <option value="12:00 tengah hari – 3:00 petang" />
                            <option value="3:00 petang – 6:00 petang" />
                          </datalist>
                        </div>
                      </div>
                    ) : (
                      <div className="bk-shop-field bk-shop-fields--spaced">
                        {effectiveFulfillmentMethod === 'cod' && deliveryCoverageAreas.length > 0 ? (
                          <p className="bk-shop-help" style={{ marginBottom: 8 }}>
                            <strong>Kawasan liputan delivery:</strong> {deliveryCoverageAreas.join(' / ')}
                          </p>
                        ) : null}
                        <label className="bk-shop-label" htmlFor="co-delivery">
                          {effectiveFulfillmentMethod === 'courier' ? 'Tarikh pengeposan pilihan' : 'Tarikh penghantaran'}
                        </label>
                        <input id="co-delivery" className="bk-shop-input" type="date" min={earliest} value={form.pickupDate} onChange={e => setForm({ ...form, pickupDate: e.target.value })} required />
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
                        <label className={`bk-shop-radio ${form.paymentMethod === method ? 'is-selected' : ''}`} key={method}>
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
                        {form.paymentMethod === 'duitnow_qr' && shop.duitnowQrUrl ? (
                          <div className="bk-shop-qr">
                            <img src={shop.duitnowQrUrl} alt="DuitNow QR kedai" />
                          </div>
                        ) : null}
                        {shop.bankInfo ? <p>{shop.bankInfo}</p> : null}
                      </div>
                    ) : null}
                    <p className="bk-shop-help">
                      Selepas pengesahan, anda akan menerima pautan untuk menyemak status tempahan dan menghantar bukti bayaran jika perlu.
                    </p>
                  </section>
                </div>

                <aside className="bk-shop-summary">
                  <h2 className="bk-shop-h3">Ringkasan tempahan</h2>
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
                  <button type="submit" className="bk-shop-btn is-block" disabled={submitting || invalidSelection || cartCount === 0 || allowedMethods.length === 0}>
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
              <p className="bk-shop-eyebrow">Tempahan diterima</p>
              <h1 className="bk-shop-title is-small">Terima kasih</h1>
              <p className="bk-shop-done-lead">
                Peniaga akan menyemak tempahan anda dan menghubungi anda semula untuk pengesahan.
              </p>

              <div className="bk-shop-done-order">
                <p className="bk-shop-label">No. tempahan</p>
                <p className="bk-shop-done-number">{done.orderNumber}</p>
              </div>

              <p className="bk-shop-done-label">Simpan pautan ini untuk menyemak status bayaran dan tempahan.</p>
              <div className="bk-shop-done-link">
                <code>{trackingUrl}</code>
                <button
                  type="button"
                  className="bk-shop-copy"
                  onClick={() => {
                    void navigator.clipboard?.writeText(trackingUrl)
                    setCopied(true)
                  }}
                >
                  {copied ? 'Disalin' : 'Salin'}
                </button>
              </div>

              <div className="bk-shop-done-actions">
                <Link className="bk-shop-btn" to={`/track/${done.trackingToken}`}>Semak status</Link>
                <button type="button" className="bk-shop-btn is-ghost" onClick={goToMenu}>Kembali ke senarai kuih</button>
              </div>
            </div>
          </section>
        ) : null}
      </main>

      <footer className="bk-shop-footer">
        <div className="bk-shop-container">
          <div className="bk-shop-footer-top">
            <div className="bk-shop-footer-brand">
              <div className="bk-shop-footer-brand-head">
                <p className="bk-shop-footer-name">{shop.name}</p>
                <span className={`bk-shop-footer-status ${storefront.canOrder ? 'is-open' : 'is-closed'}`}>
                  <span className="bk-shop-footer-dot" aria-hidden="true" />
                  {statusLabel}
                </span>
              </div>
              {(shop.address || closeAtLabel) ? (
                <div className="bk-shop-footer-meta">
                  {shop.address ? (
                    <p className="bk-shop-footer-meta-item">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10Z" />
                        <circle cx="12" cy="11" r="2.2" />
                      </svg>
                      <span>{shop.address}</span>
                    </p>
                  ) : null}
                  {closeAtLabel ? (
                    <p className="bk-shop-footer-meta-item">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M12 7v5l3 2" />
                      </svg>
                      <span>Tempahan ditutup pada {closeAtLabel}</span>
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>

            {whatsappHref ? (
              <a className="bk-shop-footer-wa" href={whatsappHref} target="_blank" rel="noreferrer">
                <span className="bk-shop-footer-wa-label">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20.5l1.6-5.2A8.5 8.5 0 1 1 21 11.5Z" />
                  </svg>
                  <span>WhatsApp {shop.whatsappPhone}</span>
                </span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M7 17 17 7M9 7h8v8" />
                </svg>
              </a>
            ) : null}
          </div>

          <div className={`bk-shop-footer-grid${hasPreorderProducts ? ' has-preorder' : ''}`}>
            <section className="bk-shop-footer-card" aria-label="Penerimaan dan caj">
              <h3>Penerimaan &amp; caj</h3>
              <dl className="bk-shop-footer-list">
                {FULFILLMENT_METHODS.map((method) => {
                  const feeSen = fulfillmentFeeSen(shop, method)
                  return (
                    <div key={method}>
                      <dt>{FULFILLMENT_LABELS[method]}</dt>
                      <dd>{feeSen > 0 ? formatRM(feeSen) : 'Percuma'}</dd>
                    </div>
                  )
                })}
              </dl>
            </section>

            <section className="bk-shop-footer-card" aria-label="Kaedah pembayaran">
              <h3>Pembayaran</h3>
              {shop.paymentMethods.length > 0 ? (
                <ul className="bk-shop-footer-list is-check">
                  {shop.paymentMethods.map((method) => (
                    <li key={method}>
                      <span>{PAYMENT_METHOD_LABELS[method as PaymentMethod] ?? method}</span>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m5 12 4.5 4.5L19 7" />
                      </svg>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="bk-shop-footer-empty">Hubungi peniaga untuk maklumat bayaran.</p>
              )}
              <p className="bk-shop-footer-note">Bayaran diselesaikan terus bersama peniaga.</p>
            </section>

            {hasPreorderProducts ? (
              <section className="bk-shop-footer-card is-preorder" aria-label="Maklumat Pre-Order">
                <h3>Maklumat Pre-Order</h3>
                <dl className="bk-shop-footer-list">
                  <div>
                    <dt>Produk dibuka</dt>
                    <dd>
                      {openPreorderCount === products.length
                        ? `${products.length} produk`
                        : `${openPreorderCount} / ${products.length} produk`}
                    </dd>
                  </div>
                  <div>
                    <dt>Tutup tempahan</dt>
                    <dd>{preorderCloseSummary}</dd>
                  </div>
                  <div>
                    <dt>Mula siap</dt>
                    <dd>{preorderReadySummary}</dd>
                  </div>
                </dl>
                <p className="bk-shop-footer-note">
                  Tarikh tutup dan siap adalah untuk semua kuih (waktu Malaysia).
                </p>
              </section>
            ) : null}
          </div>

          <div className="bk-shop-footer-bottom">
            <span>© {new Date().getFullYear()} {shop.name}</span>
            <span>Dikuasakan oleh BookingKuih</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
