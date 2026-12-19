import { useRef, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import {
  ApiErrorException,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  homeForRole,
  type OrderStatus,
  type PaymentStatus,
  type UploadResult,
  type UserResource,
} from '../../lib/api'

export function errorText(error: unknown): string {
  if (error instanceof ApiErrorException) {
    const fieldMessages = error.errors ? Object.values(error.errors).flat().join(' ') : ''
    return fieldMessages || error.message
  }
  return 'Berlaku ralat. Sila cuba lagi.'
}

export function RoleGuard({ user, role, children }: { user: UserResource; role: UserResource['role']; children: ReactNode }) {
  if (user.role !== role) return <Navigate to={homeForRole(user.role)} replace />
  return <>{children}</>
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="cf-page-header">
      <div className="cf-page-title-group">
        <h1>{title}</h1>
        {subtitle ? <p className="cf-page-subtitle">{subtitle}</p> : null}
      </div>
      {actions && <div className="bk-actions">{actions}</div>}
    </div>
  )
}

export function LoadingState() {
  return <div className="bk-empty" role="status">Memuatkan…</div>
}

export function ErrorBox({ message }: { message: string }) {
  return <div className="bk-alert-error" role="alert">{message}</div>
}

export function SuccessBox({ message }: { message: string }) {
  return <div className="bk-alert-success" role="status">{message}</div>
}

export function EmptyState({ text }: { text: string }) {
  return <div className="bk-empty">{text}</div>
}

const PAYMENT_BADGE: Record<PaymentStatus, string> = {
  unpaid: 'bk-badge-red',
  deposit_paid: 'bk-badge-orange',
  pending_review: 'bk-badge-purple',
  fully_paid: 'apple-badge-green',
  refunded: 'bk-badge-gray',
}

const ORDER_BADGE: Record<OrderStatus, string> = {
  received: 'apple-badge-blue',
  confirmed: 'apple-badge-blue',
  preparing: 'bk-badge-orange',
  ready_for_pickup: 'apple-badge-green',
  out_for_delivery: 'bk-badge-purple',
  completed: 'bk-badge-gray',
  cancelled: 'bk-badge-red',
}

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  return <span className={`apple-badge ${PAYMENT_BADGE[status]}`}>{PAYMENT_STATUS_LABELS[status]}</span>
}

export function OrderBadge({ status }: { status: OrderStatus }) {
  return <span className={`apple-badge ${ORDER_BADGE[status]}`}>{ORDER_STATUS_LABELS[status]}</span>
}

/** ISO timestamp -> value suitable for <input type="datetime-local"> (local time). */
export function toLocalInputValue(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function ImageUploadField({
  label,
  value,
  onChange,
  upload,
  disabled,
  hint,
  previewClassName,
}: {
  label: string
  value: string | null
  onChange: (url: string | null) => void
  upload: (file: File) => Promise<UploadResult>
  disabled?: boolean
  hint?: string
  previewClassName?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')

  async function handleFile(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setUploadError('')
    try {
      const result = await upload(file)
      onChange(result.url)
    } catch (error) {
      setUploadError(errorText(error))
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="apple-input-group">
      <span className="apple-label">{label}</span>
      <div className={`mk-upload ${value ? 'has-image' : ''}`}>
        {value ? (
          <img
            src={value}
            alt={label}
            className={previewClassName ? `bk-thumb mk-upload-preview ${previewClassName}` : 'bk-thumb mk-upload-preview'}
          />
        ) : null}
        <div className="mk-upload-actions">
          <button
            type="button"
            className="apple-btn-secondary bk-btn-small"
            disabled={disabled || uploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? 'Memuat naik…' : value ? 'Tukar imej' : 'Muat naik imej'}
          </button>
          {value ? (
            <button
              type="button"
              className="apple-btn-danger bk-btn-small"
              disabled={disabled}
              onClick={() => onChange(null)}
            >
              Buang
            </button>
          ) : null}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          style={{ display: 'none' }}
          onChange={(event) => {
            void handleFile(event.target.files?.[0])
            event.target.value = ''
          }}
        />
      </div>
      {hint ? <small className="mk-field-hint">{hint}</small> : null}
      {uploadError ? <span className="apple-error-text">{uploadError}</span> : null}
    </div>
  )
}
