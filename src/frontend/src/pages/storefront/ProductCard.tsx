import { preorderOpen, productOpenForOrder } from '../../../../helpers/sales'
import { useState } from 'react'
import jar from '../../assets/images/balang-kuih.svg'
import { formatRM, type ProductResource, type PublicShopResource, type StorefrontProduct } from '../../lib/api'

export type CartLine = { quantity: number }

export function ProductImage({ product }: { product: ProductResource }) {
  const [failed, setFailed] = useState(false)
  const photo = failed ? null : product.imageUrl
  return (
    <img
      src={photo || jar}
      alt={photo ? product.name : 'Ilustrasi balang kuih'}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  )
}

export type Offer = {
  key: string
  item: StorefrontProduct
  price: number
  line?: CartLine
}

export type SetQuantity = (key: string, quantity: number) => void

type OfferProps = { offer: Offer; canOrder: boolean; shop: PublicShopResource; setQuantity: SetQuantity }

export function QuantityStepper({ offer, canOrder, shop, setQuantity }: OfferProps) {
  const { key, item, line } = offer
  const qty = line?.quantity ?? 0
  return (
    <div className="bk-shop-stepper">
      <button
        type="button"
        disabled={qty <= 0}
        onClick={() => setQuantity(key, qty - 1)}
        aria-label={'Kurangkan ' + item.product.name}
      >
        −
      </button>
      <span aria-live="polite">{qty}</span>
      <button
        type="button"
        disabled={!canOrder || !productOpenForOrder(item.product, shop)}
        onClick={() => setQuantity(key, qty + 1)}
        aria-label={'Tambah ' + item.product.name}
      >
        +
      </button>
    </div>
  )
}

export function ProductCard({ offer, canOrder, shop, setQuantity }: OfferProps) {
  const { item, price, line } = offer
  const { product } = item
  const closed = !canOrder || !productOpenForOrder(product, shop)
  const isReadystock = shop.saleType === 'readystock'

  return (
    <article className="bk-shop-product">
      <div className="bk-shop-product-media">
        <ProductImage product={product} />
        {isReadystock ? (
          <span className="bk-shop-product-label is-ready">Ready Stock</span>
        ) : !preorderOpen(shop) ? (
          <span className="bk-shop-product-label is-sold">Pre-Order · Ditutup</span>
        ) : (
          <span className="bk-shop-product-label is-preorder">Pre-Order</span>
        )}
      </div>
      <div className="bk-shop-product-body">
        <h3>{product.name}</h3>
        <p className="bk-shop-product-meta">{product.piecesPerJar} biji / balang</p>
        <div className="bk-shop-product-foot">
          <p className="bk-shop-product-price">
            <span>{formatRM(price)}</span>
          </p>
          {closed && !line ? (
            <button
              type="button"
              className="bk-shop-btn bk-shop-add"
              disabled
              aria-label={'Ditutup ' + product.name}
            >
              Ditutup
            </button>
          ) : (
            <QuantityStepper offer={offer} canOrder={canOrder} shop={shop} setQuantity={setQuantity} />
          )}
        </div>
      </div>
    </article>
  )
}
