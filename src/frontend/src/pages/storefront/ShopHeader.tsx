import { memo, useState } from 'react'
import ketupat from '../../assets/images/ketupat.svg'
import { formatRM, type PublicShopResource } from '../../lib/api'

type ShopHeaderProps = {
  shop: PublicShopResource
  cartCount: number
  subtotalSen: number | null
  canOrder: boolean
  goHome: () => void
}

export const ShopHeader = memo(function ShopHeader({
  shop,
  cartCount,
  subtotalSen,
  canOrder,
  goHome,
}: ShopHeaderProps) {
  const [logoFailed, setLogoFailed] = useState(false)
  const hasLogo = Boolean(shop.logoUrl && !logoFailed)

  return (
    <header className="bk-shop-header">
      <div className="bk-shop-container bk-shop-header-inner">
        <button type="button" className="bk-shop-brand" onClick={goHome}>
          <span className="bk-shop-brand-frame">
            <img
              className={`bk-shop-brand-logo ${hasLogo ? 'is-photo' : 'is-mark'}`}
              src={hasLogo ? shop.logoUrl! : ketupat}
              width={40}
              height={40}
              decoding="async"
              alt=""
              onError={() => setLogoFailed(true)}
            />
          </span>
          <span className="bk-shop-brand-name">{shop.name}</span>
        </button>

        {subtotalSen !== null && cartCount > 0 ? (
          <a
            className="bk-shop-header-cart"
            href="#ringkasan"
            aria-label={`Lihat ringkasan tempahan, ${cartCount} balang, ${formatRM(subtotalSen)}`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 7h12l1 13H5L6 7Z" />
              <path d="M9 7a3 3 0 0 1 6 0" />
            </svg>
            <span className="bk-shop-header-cart-count">{cartCount}</span>
            <span>{formatRM(subtotalSen)}</span>
          </a>
        ) : (
          <span className={`bk-shop-header-pill ${canOrder ? 'is-open' : 'is-closed'}`}>
            <span className={`bk-shop-dot ${canOrder ? 'is-open' : 'is-closed'}`} aria-hidden="true" />
            {canOrder ? 'Tempahan dibuka' : 'Tempahan ditutup'}
          </span>
        )}
      </div>
    </header>
  )
})
