import { getTodayDateInputValue, parseLocalDate } from './date'

export function normalizeProductBatches(product) {
  if (Array.isArray(product?.batches) && product.batches.length > 0) {
    return product.batches.map((batch) => ({
      id: batch.id || crypto.randomUUID(),
      quantity: Number(batch.quantity) || 0,
      costPrice: Number(batch.costPrice) || 0,
      expiryDate: batch.expiryDate || '',
      addedAt: batch.addedAt ?? null,
    }))
  }

  if (!product) return []

  const hasLegacyStock = Number(product.quantity) > 0 || Boolean(product.expiryDate)
  if (!hasLegacyStock) return []

  return [{
    id: crypto.randomUUID(),
    quantity: Number(product.quantity) || 0,
    costPrice: Number(product.costPrice) || 0,
    expiryDate: product.expiryDate || '',
    addedAt: null,
  }]
}

export function summarizeBatches(batches) {
  const normalized = batches.map((batch) => ({
    id: batch.id || crypto.randomUUID(),
    quantity: Number(batch.quantity) || 0,
    costPrice: Number(batch.costPrice) || 0,
    expiryDate: batch.expiryDate || '',
    addedAt: batch.addedAt ?? null,
  }))

  const quantity = normalized.reduce((sum, batch) => sum + batch.quantity, 0)

  const activeExpiryDates = normalized
    .filter((batch) => batch.quantity > 0 && batch.expiryDate)
    .map((batch) => batch.expiryDate)
    .sort()
  const allExpiryDates = normalized
    .map((batch) => batch.expiryDate)
    .filter(Boolean)
    .sort()
  const expiryDate = activeExpiryDates[0] ?? allExpiryDates[0] ?? ''

  let costPrice = 0
  if (quantity > 0) {
    const totalCost = normalized.reduce(
      (sum, batch) => sum + batch.quantity * batch.costPrice,
      0,
    )
    costPrice = Number((totalCost / quantity).toFixed(2))
  } else if (normalized.length > 0) {
    costPrice = normalized[normalized.length - 1].costPrice
  }

  return {
    batches: normalized,
    quantity,
    costPrice,
    expiryDate,
  }
}

export function isBatchExpired(batch, today = getTodayDateInputValue()) {
  return Boolean(batch?.expiryDate) && batch.expiryDate < today
}

export function getAvailableNonExpiredStock(product, today = getTodayDateInputValue()) {
  return normalizeProductBatches(product).reduce((sum, batch) => {
    if (batch.quantity > 0 && !isBatchExpired(batch, today)) {
      return sum + batch.quantity
    }
    return sum
  }, 0)
}

export function deductBatchesFEFO(batches, quantityToSell, today = getTodayDateInputValue()) {
  const updatedBatches = batches.map((batch) => ({ ...batch }))
  const sortedIndices = updatedBatches
    .map((batch, index) => ({ batch, index }))
    .filter(({ batch }) => batch.quantity > 0 && !isBatchExpired(batch, today))
    .sort((first, second) => {
      if (!first.batch.expiryDate && !second.batch.expiryDate) return 0
      if (!first.batch.expiryDate) return 1
      if (!second.batch.expiryDate) return -1
      return first.batch.expiryDate.localeCompare(second.batch.expiryDate)
    })

  let remaining = quantityToSell
  const batchesUsed = []

  for (const { index } of sortedIndices) {
    if (remaining <= 0) break
    const batch = updatedBatches[index]
    const usedQty = Math.min(remaining, batch.quantity)

    updatedBatches[index] = {
      ...batch,
      quantity: batch.quantity - usedQty,
    }
    batchesUsed.push({
      batchId: batch.id,
      quantity: usedQty,
      costPrice: Number(batch.costPrice) || 0,
      expiryDate: batch.expiryDate || '',
    })
    remaining -= usedQty
  }

  if (remaining > 0) {
    throw new Error('Not enough non-expired stock available for this sale.')
  }

  return {
    updatedBatches: updatedBatches.filter((batch) => batch.quantity > 0),
    batchesUsed,
  }
}

export function getBatchStatus(batch, now = new Date()) {
  if (Number(batch.quantity) <= 0) {
    return { label: 'Empty', tone: 'default', daysRemaining: null }
  }

  const expiry = parseLocalDate(batch.expiryDate)
  if (!expiry) {
    return { label: 'Good', tone: 'ok', daysRemaining: null }
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const millisecondsPerDay = 24 * 60 * 60 * 1000
  const daysRemaining = Math.round((expiry.getTime() - today.getTime()) / millisecondsPerDay)

  if (daysRemaining < 0) {
    return { label: 'Expired', tone: 'danger', daysRemaining }
  }
  if (daysRemaining <= 30) {
    return { label: 'Expiring soon', tone: 'warning', daysRemaining }
  }
  return { label: 'Good', tone: 'ok', daysRemaining }
}

export function sortBatchesByEarliestExpiry(batches) {
  return [...batches].sort((first, second) => {
    if (!first.expiryDate && !second.expiryDate) return 0
    if (!first.expiryDate) return 1
    if (!second.expiryDate) return -1
    return first.expiryDate.localeCompare(second.expiryDate)
  })
}
