import { useEffect, useState, type FormEvent } from 'react'
import { AppLayout } from '../../components/AppLayout'
import { api, formatRM, rmInputValue, senFromRMInput, type SubscriptionPlanResource } from '../../lib/api'
import {
  EmptyState,
  ErrorBox,
  LoadingState,
  PageHeader,
  RoleGuard,
  SuccessBox,
  errorText,
} from '../merchant/shared'

function PlansContent() {
  const [plans, setPlans] = useState<SubscriptionPlanResource[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ name: '', description: '', priceRm: '', durationDays: '30', isActive: true })

  async function load() {
    setPlans(await api.listAllPlans())
  }

  useEffect(() => {
    load()
      .catch((err: unknown) => setError(errorText(err)))
      .finally(() => setLoading(false))
  }, [])

  function startCreate() {
    setEditingId(null)
    setForm({ name: '', description: '', priceRm: '', durationDays: '30', isActive: true })
    setShowForm(true)
    setSuccess('')
  }

  function startEdit(plan: SubscriptionPlanResource) {
    setEditingId(plan.id)
    setForm({
      name: plan.name,
      description: plan.description ?? '',
      priceRm: rmInputValue(plan.priceSen),
      durationDays: String(plan.durationDays),
      isActive: plan.isActive,
    })
    setShowForm(true)
    setSuccess('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setSuccess('')
    const priceSen = senFromRMInput(form.priceRm)
    if (priceSen === null) {
      setError('Sila masukkan harga pakej yang sah.')
      return
    }
    setSaving(true)
    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      priceSen,
      durationDays: Number.parseInt(form.durationDays, 10),
      isActive: form.isActive,
    }
    try {
      if (editingId === null) await api.createPlan(payload)
      else await api.updatePlan(editingId, payload)
      setSuccess(editingId === null ? 'Pakej dicipta.' : 'Pakej dikemas kini.')
      setShowForm(false)
      setEditingId(null)
      await load()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(plan: SubscriptionPlanResource) {
    if (!window.confirm(`Padam pakej "${plan.name}"? Peniaga yang menggunakan pakej ini akan kekal dengan langganan semasa mereka.`)) return
    setError('')
    try {
      await api.deletePlan(plan.id)
      setSuccess('Pakej dipadam.')
      await load()
    } catch (err) {
      setError(errorText(err))
    }
  }

  return (
    <div>
      <PageHeader title="Pakej Langganan" subtitle="Pakej SaaS yang boleh diberikan kepada peniaga oleh Admin Global."
        actions={!showForm && <button type="button" className="apple-btn-primary" onClick={startCreate}>+ Pakej baharu</button>} />
      {error ? <ErrorBox message={error} /> : null}
      {success ? <SuccessBox message={success} /> : null}

      {showForm ? (
        <form onSubmit={handleSubmit} className="bk-card mk-editor">
          <h2>{editingId ? 'Kemaskini pakej' : 'Pakej baharu'}</h2>
          <div className="bk-grid-2">
            <div className="apple-input-group">
              <label className="apple-label" htmlFor="pl-name">Nama pakej</label>
              <input autoFocus id="pl-name" className="apple-input" placeholder="Contoh: Pro Musim Raya" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div className="apple-input-group">
              <label className="apple-label" htmlFor="pl-price">Harga (RM)</label>
              <input id="pl-price" className="apple-input" inputMode="decimal" value={form.priceRm} onChange={(e) => setForm({ ...form, priceRm: e.target.value })} required />
            </div>
            <div className="apple-input-group">
              <label className="apple-label" htmlFor="pl-days">Tempoh (hari)</label>
              <input id="pl-days" className="apple-input" inputMode="numeric" value={form.durationDays} onChange={(e) => setForm({ ...form, durationDays: e.target.value })} required />
            </div>
            <div className="apple-input-group">
              <label className="apple-label" htmlFor="pl-desc">Penerangan (pilihan)</label>
              <input id="pl-desc" className="apple-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
          </div>
          <label className="bk-check-row">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
            Pakej aktif (dipaparkan kepada peniaga)
          </label>
          <div className="bk-actions">
            <button type="submit" className="apple-btn-primary" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan pakej'}
            </button>
            <button type="button" className="apple-btn-secondary bk-btn-small" onClick={() => setShowForm(false)}>
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {!showForm && (loading ? (
        <LoadingState />
      ) : plans.length === 0 ? (
        <EmptyState text="Belum ada pakej. Cipta pakej pertama untuk langganan peniaga." />
      ) : (
        <section className="bk-card mk-catalog">
          <div className="mk-row">
            <h2>Senarai pakej ({plans.length})</h2>
            <small>{plans.filter(plan => plan.isActive).length} aktif</small>
          </div>
          {plans.map(plan => (
            <article key={plan.id}>
              <div className="mk-product">
                <span className="bk-thumb" aria-hidden="true">{plan.name.charAt(0)}</span>
                <div>
                  <h3>{plan.name}</h3>
                  {plan.description ? <small>{plan.description}</small> : <small>Tiada penerangan</small>}
                </div>
              </div>
              <div>
                <strong>{formatRM(plan.priceSen)}</strong>
                <small>{plan.durationDays} hari</small>
              </div>
              {plan.isActive ? (
                <span className="apple-badge apple-badge-green">Aktif</span>
              ) : (
                <span className="apple-badge bk-badge-gray">Tidak aktif</span>
              )}
              <div className="bk-actions">
                <button type="button" className="apple-btn-secondary bk-btn-small" onClick={() => startEdit(plan)}>Kemaskini</button>
                <button type="button" className="apple-btn-danger bk-btn-small" onClick={() => void handleDelete(plan)}>Padam</button>
              </div>
            </article>
          ))}
        </section>
      ))}
    </div>
  )
}

export default function AdminPlans() {
  return (
    <AppLayout>
      {({ user }) => (
        <RoleGuard user={user} role="admin">
          <PlansContent />
        </RoleGuard>
      )}
    </AppLayout>
  )
}
