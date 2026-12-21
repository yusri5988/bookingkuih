import { memo } from 'react'
import { FULFILLMENT_METHODS, fulfillmentFeeSen } from '../../../../helpers/fulfillment'
import {
  FULFILLMENT_LABELS,
  PAYMENT_METHOD_LABELS,
  formatRM,
  whatsappDigits,
  type PaymentMethod,
  type PublicShopResource,
} from '../../lib/api'

type ShopFooterProps = {
  shop: PublicShopResource
  canOrder: boolean
  statusLabel: string
  closeAtLabel: string | null
  hasPreorderProducts: boolean
  openPreorderCount: number
  totalProducts: number
  preorderCloseSummary: string
  preorderReadySummary: string
}

export const ShopFooter = memo(function ShopFooter({
  shop,
  canOrder,
  statusLabel,
  closeAtLabel,
  hasPreorderProducts,
  openPreorderCount,
  totalProducts,
  preorderCloseSummary,
  preorderReadySummary,
}: ShopFooterProps) {
  const whatsappHref = shop.whatsappPhone ? `https://wa.me/${whatsappDigits(shop.whatsappPhone)}` : null

  return (
    <footer className="bk-shop-footer">
      <div className="bk-shop-container">
        <div className="bk-shop-footer-top">
          <div className="bk-shop-footer-brand">
            <div className="bk-shop-footer-brand-head">
              <p className="bk-shop-footer-name">{shop.name}</p>
              <span className={`bk-shop-footer-status ${canOrder ? 'is-open' : 'is-closed'}`}>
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
              <ul className="bk-shop-footer-list">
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
                    {openPreorderCount === totalProducts
                      ? `${totalProducts} produk`
                      : `${openPreorderCount} / ${totalProducts} produk`}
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
  )
})
