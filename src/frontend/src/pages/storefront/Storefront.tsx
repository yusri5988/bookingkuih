import { allowedFulfillmentMethods, FULFILLMENT_METHODS } from '../../../../helpers/fulfillment'
import { preorderOpen, productOpenForOrder, productVisibleInStorefront, SALE_TYPE_LABELS, todayMalaysia, type SaleType } from '../../../../helpers/sales'
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ApiErrorException,
  FULFILLMENT_LABELS,
  api,
  formatDate,
  formatRM,
  type StorefrontResource,
} from '../../lib/api'
import { ProductCard, ProductImage, QuantityStepper, type CartLine, type Offer } from './ProductCard'
import { ShopHeader } from './ShopHeader'
import { ShopFooter } from './ShopFooter'
import { formatDateDMY, loadCart, saveCart, shopBasePath } from './cart'
import village from '../../assets/images/malam-syawal.svg'
import ketupat from '../../assets/images/ketupat.svg'
import './storefront.css'

export default function Storefront() {
  const { slug = '' } = useParams()
  return <Shop key={slug} slug={slug} />
}

function Shop({ slug }: { slug: string }) {
  const navigate = useNavigate()
  const location = useLocation()
  const basePath = shopBasePath(slug, location.pathname)

  const [storefront, setStorefront] = useState<StorefrontResource | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('default')
  const [sortOpen, setSortOpen] = useState(false)
  const [cart, setCart] = useState<Record<string, CartLine>>(() => loadCart(slug))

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
        setCart((current) => Object.fromEntries(Object.entries(current).filter(([id]) => availableIds.has(id))))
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
    saveCart(slug, cart)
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

  const shopFulfillmentSummary = useMemo(() => {
    const available = allowedFulfillmentMethods(products.map((p) => p.product))
    const list = available.length > 0 ? available : FULFILLMENT_METHODS
    return list.map((method) => FULFILLMENT_LABELS[method]).join(' · ')
  }, [products])

  const subtotalSen = useMemo(
    () => cartLines.reduce((sum, { line, unitPrice }) => sum + unitPrice * line.quantity, 0),
    [cartLines],
  )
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

  const scrollTop = useCallback(() => {
    window.scrollTo({ top: 0 })
  }, [])

  const openCheckout = useCallback(() => {
    saveCart(slug, cart)
    navigate(`${basePath}/checkout`)
    window.scrollTo({ top: 0 })
  }, [basePath, cart, navigate, slug])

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
  const showMobileBar = cartCount > 0

  return (
    <div className={`bk-shop${showMobileBar ? ' has-mobile-bar' : ''}`} lang="ms">
      <title>{`${shop.name} | Tempahan Kuih Raya`}</title>
      <link rel="icon" href={ketupat} type="image/svg+xml" />
      <ShopHeader
        shop={shop}
        cartCount={cartCount}
        subtotalSen={cartCount > 0 ? subtotalSen : null}
        canOrder={storefront.canOrder}
        goHome={scrollTop}
      />

      <main>
        {!storefront.canOrder ? (
          <div className="bk-shop-container">
            <p className="bk-shop-notice">Tempahan sedang ditutup buat masa ini. Hubungi peniaga atau cuba semula kemudian.</p>
          </div>
        ) : null}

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
                    <div className="bk-shop-search-row">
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
                      {products.length > 1 ? (
                        <button
                          type="button"
                          className={`bk-shop-filter-btn${sortOpen ? ' is-open' : ''}${sort !== 'default' ? ' is-active' : ''}`}
                          aria-expanded={sortOpen}
                          aria-controls="menu-sort-panel"
                          aria-label={sortOpen ? 'Tutup pilihan susunan' : 'Buka pilihan susunan'}
                          title="Susun ikut"
                          onClick={() => setSortOpen((open) => !open)}
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M4 6h16M7 12h10M10 18h4" />
                          </svg>
                          {sort !== 'default' ? <span className="bk-shop-filter-dot" aria-hidden="true" /> : null}
                        </button>
                      ) : null}
                    </div>
                  </div>
                  {products.length > 1 ? (
                    <div
                      id="menu-sort-panel"
                      className={`bk-shop-sort-collapse${sortOpen ? ' is-open' : ''}`}
                      aria-hidden={!sortOpen}
                    >
                      <div className="bk-shop-sort-collapse-inner">
                        <div className="bk-shop-sort-wrap">
                          <label className="bk-shop-tools-label" htmlFor="menu-sort">Susun ikut</label>
                          <div className="bk-shop-sort-control">
                            <select
                              id="menu-sort"
                              className="bk-shop-select"
                              tabIndex={sortOpen ? undefined : -1}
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
                    <div className={`bk-shop-summary-note${isPreorderShop ? ' is-preorder' : ' is-ready'}`}>
                      <span className="bk-shop-summary-note-icon" aria-hidden="true">
                        {isPreorderShop ? (
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="3" y="5" width="18" height="16" rx="3" />
                            <path d="M16 3v4M8 3v4M3 10h18" />
                          </svg>
                        ) : (
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="m5 12 4.5 4.5L19 7" />
                          </svg>
                        )}
                      </span>
                      <div className="bk-shop-summary-note-body">
                        <div className="bk-shop-summary-note-head">
                          <strong>{isPreorderShop ? 'Pre-Order' : 'Ready Stock'}</strong>
                          {isPreorderShop ? (
                            <span className="bk-shop-summary-note-date">{`Siap awal: ${formatDateDMY(earliest)}`}</span>
                          ) : null}
                        </div>
                        <p>
                          {isPreorderShop
                            ? 'Semua kuih dalam tempahan ini akan diterima bersama.'
                            : 'Sedia untuk diambil atau dihantar seawal hari ini.'}
                        </p>
                      </div>
                    </div>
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
