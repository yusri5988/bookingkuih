import { useState } from 'react'
import ketupat from '../../assets/images/ketupat.svg'
import { formatRM, type PublicShopResource } from '../../lib/api'

type ShopHeaderProps = {
  shop: PublicShopResource
  subtotalSen: number | null
  goHome: () => void
}

export function ShopHeader({ shop, subtotalSen, goHome }: ShopHeaderProps) {
  const [logoFailed, setLogoFailed] = useState(false)

  return (
    <header className="bk-shop-header">
      <div className="bk-shop-container bk-shop-header-inner">
        <button type="button" className="bk-shop-brand" onClick={goHome}>
          <img className="bk-shop-brand-logo" src={shop.logoUrl && !logoFailed ? shop.logoUrl : ketupat} alt="" onError={() => setLogoFailed(true)} />
          <span className="bk-shop-brand-name">{shop.name}</span>
        </button>
        {subtotalSen !== null && (
          <a
            className="bk-shop-summary-link"
            href="#ringkasan"
            aria-label={`Lihat ringkasan tempahan, ${formatRM(subtotalSen)}`}
          >
            {formatRM(subtotalSen)} <span aria-hidden="true">↓</span>
          </a>
        )}
      </div>
    </header>
  )
}
