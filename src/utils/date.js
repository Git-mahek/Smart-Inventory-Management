const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

export function formatDate(date, locale) {
  if (!date) return ''

  const value = date instanceof Date ? date : new Date(date)
  return Number.isNaN(value.getTime())
    ? ''
    : value.toLocaleDateString(locale)
}

export function getTodayDateInputValue(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseLocalDate(dateValue) {
  if (!dateValue) return null
  if (dateValue instanceof Date) {
    return Number.isNaN(dateValue.getTime())
      ? null
      : new Date(dateValue.getFullYear(), dateValue.getMonth(), dateValue.getDate())
  }
  if (typeof dateValue === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    const [year, month, day] = dateValue.split('-').map(Number)
    return new Date(year, month - 1, day)
  }
  const parsed = new Date(dateValue)
  return Number.isNaN(parsed.getTime())
    ? null
    : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate())
}

export function formatDisplayDate(dateValue) {
  const parsed = parseLocalDate(dateValue)
  if (!parsed) return '—'
  return `${parsed.getDate()} ${SHORT_MONTHS[parsed.getMonth()]} ${parsed.getFullYear()}`
}

export function formatSaleDateTime(createdAt, soldAt) {
  const raw = createdAt?.toDate ? createdAt.toDate() : (soldAt || createdAt)
  if (!raw) return 'Just now'

  const parsed = raw instanceof Date ? raw : new Date(raw)
  if (Number.isNaN(parsed.getTime())) return '—'

  return parsed.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatCurrency(value) {
  return typeof value === 'number' && Number.isFinite(value)
    ? `₹${value.toFixed(2)}`
    : '—'
}
