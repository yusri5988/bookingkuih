import { useEffect, useState, type FormEvent } from 'react'
import { FULFILLMENT_LABELS } from '../../../../helpers/fulfillment'
import { AppLayout } from '../../components/AppLayout'
import {
  api,
  formatRM,
  rmInputValue,
  senFromRMInput,
  type ProductResource,
} from '../../lib/api'
import {
  EmptyState,
  ErrorBox,
  ImageUploadField,
  LoadingState,
  PageHeader,
  RoleGuard,
  SuccessBox,
  errorText,
} from './shared'

function emptyForm() {
  return {
    name: '',
    description: '',
    imageUrl: null as string | null,
    priceRm: '',
    piecesPerJar: '50',
    pickupEnabled: true,
    deliveryEnabled: true,
    postageEnabled: true,
    deliveryAreas: '',
    isAvailable: true,
  }
}

function ProductsContent() {
  const [products, setProducts] = useState<ProductResource[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm())

  async function load() {
    const rows = await api.listProducts()
    setProducts(rows)
  }

  useEffect(() => {
    load()
      .catch((err: unknown) => setError(errorText(err)))
      .finally(() => setLoading(false))
  }, [])

  function startCreate() {
    setEditingId(null)
    setForm(emptyForm())
    setShowForm(true)
    setError('')
    setSuccess('')
  }

  function startEdit(product: ProductResource) {
    setEditingId(product.id)
    setForm({
      name: product.name,
      description: product.description ?? '',
      imageUrl: product.imageUrl,
      priceRm: rmInputValue(product.priceSen),
      piecesPerJar: String(product.piecesPerJar),
      pickupEnabled: product.pickupEnabled,
      deliveryEnabled: product.deliveryEnabled,
      postageEnabled: product.postageEnabled,
      deliveryAreas: product.deliveryAreas ?? '',
      isAvailable: product.isAvailable,
    })
    setShowForm(true)
    setError('')
    setSuccess('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setSuccess('')
    setSaving(true)

    const priceSen = senFromRMInput(form.priceRm)
    if (priceSen === null || priceSen <= 0) {
      setError('Sila masukkan harga yang sah.')
      setSaving(false)
      return
    }
    if (!form.pickupEnabled && !form.deliveryEnabled && !form.postageEnabled) {
      setError('Sila pilih sekurang-kurangnya satu cara penerimaan (Pick Up, Delivery atau Postage).')
      setSaving(false)
      return
    }
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      imageUrl: form.imageUrl,
      priceSen,
      piecesPerJar: Number.parseInt(form.piecesPerJar, 10) || 1,
      pickupEnabled: form.pickupEnabled,
      deliveryEnabled: form.deliveryEnabled,
      postageEnabled: form.postageEnabled,
      deliveryAreas: form.deliveryEnabled ? (form.deliveryAreas.trim() || null) : null,
      isAvailable: form.isAvailable,
    }

    try {
      if (editingId === null) {
        await api.createProduct(payload)
        setSuccess('Produk dicipta.')
      } else {
        await api.updateProduct(editingId, payload)
        setSuccess('Produk dikemas kini.')
      }
      setShowForm(false)
      setEditingId(null)
      setForm(emptyForm())
      await load()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(product: ProductResource) {
    if (!window.confirm(`Padam produk "${product.name}"? Tempahan sedia ada tidak akan terjejas.`)) return
    setError('')
    try {
      await api.deleteProduct(product.id)
      setSuccess('Produk dipadam.')
      await load()
    } catch (err) {
      setError(errorText(err))
    }
  }

  return (
    <div>
      <PageHeader title="Produk" subtitle="Urus harga dan ketersediaan kuih."
        actions={!showForm && <button type="button" className="apple-btn-primary" onClick={startCreate}>+ Tambah produk</button>} />
      {error ? <ErrorBox message={error} /> : null}
      {success ? <SuccessBox message={success} /> : null}

      {showForm ? (
        <form onSubmit={handleSubmit} className="bk-card mk-editor">
          <h2>{editingId ? 'Kemas kini produk' : 'Produk baharu'}</h2>
          <div className="apple-input-group">
            <label className="apple-label" htmlFor="p-name">Nama kuih</label>
            <input autoFocus id="p-name" className="apple-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>

          <h3>Cara penerimaan &amp; kawasan liputan</h3>
          <div className="bk-sales-settings" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  role="switch"
                  checked={form.pickupEnabled}
                  onChange={(e) => setForm({ ...form, pickupEnabled: e.target.checked })}
                />
                {FULFILLMENT_LABELS.pickup}
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  role="switch"
                  checked={form.deliveryEnabled}
                  onChange={(e) => setForm({ ...form, deliveryEnabled: e.target.checked })}
                />
                {FULFILLMENT_LABELS.cod}
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  role="switch"
                  checked={form.postageEnabled}
                  onChange={(e) => setForm({ ...form, postageEnabled: e.target.checked })}
                />
                {FULFILLMENT_LABELS.courier}
              </label>
            </div>
            {form.deliveryEnabled ? (
              <div className="apple-input-group" style={{ marginBottom: 0 }}>
                <label className="apple-label" htmlFor="p-delivery-areas" style={{ display: 'block', fontWeight: 600 }}>Kawasan liputan delivery</label>
                <input
                  id="p-delivery-areas"
                  className="apple-input"
                  maxLength={500}
                  placeholder="Contoh: Sekitar Shah Alam, Klang & Subang Jaya"
                  value={form.deliveryAreas}
                  onChange={(e) => setForm({ ...form, deliveryAreas: e.target.value })}
                />
                <small>Dipaparkan kepada pelanggan di kedai dan semasa checkout jika mereka memilih Delivery.</small>
              </div>
            ) : null}
          </div>

          <ImageUploadField
            label="Gambar produk"
            value={form.imageUrl}
            onChange={(url) => setForm({ ...form, imageUrl: url })}
            upload={(file) => api.uploadMerchantImage(file)}
          />

          <div className="apple-input-group">
            <label className="apple-label" htmlFor="p-desc">Penerangan</label>
            <textarea id="p-desc" className="apple-input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>

          <h3>Harga dan kuantiti</h3>
          <div className="bk-grid-2">
            <div className="apple-input-group">
              <label className="apple-label" htmlFor="p-price">Harga (RM / balang)</label>
              <input id="p-price" className="apple-input" inputMode="decimal" placeholder="28.00" value={form.priceRm} onChange={(e) => setForm({ ...form, priceRm: e.target.value })} required />
            </div>
            <div className="apple-input-group">
              <label className="apple-label" htmlFor="p-pieces">Bilangan biji setiap balang</label>
              <input id="p-pieces" className="apple-input" inputMode="numeric" value={form.piecesPerJar} onChange={(e) => setForm({ ...form, piecesPerJar: e.target.value })} required />
            </div>
          </div>

          <label className="bk-check-row">
            <input type="checkbox" checked={form.isAvailable} onChange={(e) => setForm({ ...form, isAvailable: e.target.checked })} />
            Tersedia — paparkan produk dan terima tempahan di kedai
          </label>

          <div className="bk-actions" style={{ marginTop: 14 }}>
            <button type="submit" className="apple-btn-primary" disabled={saving} style={{ width: 'auto', padding: '10px 22px' }}>
              {saving ? 'Menyimpan…' : 'Simpan produk'}
            </button>
            <button
              type="button"
              className="apple-btn-secondary bk-btn-small"
              onClick={() => {
                setShowForm(false)
                setEditingId(null)
              }}
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {!showForm && (loading ? (
        <LoadingState />
      ) : products.length === 0 ? (
        <EmptyState text="Tambah produk pertama anda untuk mula menerima tempahan." />
      ) : (
        <section className="bk-card mk-catalog">
          <div className="mk-row">
            <h2>Katalog ({products.length})</h2>
            <small>{products.filter((product) => product.isAvailable).length} tersedia</small>
          </div>
          {products.map(product => (
            <article key={product.id}>
              <div className="mk-product">
                {product.imageUrl ? <img src={product.imageUrl} alt="" className="bk-thumb" /> : (
                  <span className="bk-thumb" aria-hidden="true">{product.name.charAt(0)}</span>
                )}
                <div>
                  <div className="mk-product-title-row">
                    <h3>{product.name}</h3>
                  </div>
                  <small>
                    {product.piecesPerJar} biji/balang
                  </small>
                  <small>
                    {[
                      product.pickupEnabled && FULFILLMENT_LABELS.pickup,
                      product.deliveryEnabled && (product.deliveryAreas ? `${FULFILLMENT_LABELS.cod} (${product.deliveryAreas})` : FULFILLMENT_LABELS.cod),
                      product.postageEnabled && FULFILLMENT_LABELS.courier,
                    ].filter(Boolean).join(' · ')}
                  </small>
                </div>
              </div>
              <div>
                <small>{formatRM(product.priceSen)}</small>
              </div>
              {product.isAvailable ? (
                <span className="apple-badge apple-badge-green">Tersedia</span>
              ) : (
                <span className="apple-badge bk-badge-gray">Tidak tersedia</span>
              )}
              <div className="bk-actions">
                <button type="button" className="apple-btn-secondary bk-btn-small" onClick={() => startEdit(product)}>Kemas kini</button>
                <button type="button" className="apple-btn-danger bk-btn-small" onClick={() => void handleDelete(product)}>Padam</button>
              </div>
            </article>
          ))}
        </section>
      ))}
    </div>
  )
}

export default function MerchantProducts() {
  return (
    <AppLayout>
      {({ user }) => (
        <RoleGuard user={user} role="merchant">
          <ProductsContent />
        </RoleGuard>
      )}
    </AppLayout>
  )
}
