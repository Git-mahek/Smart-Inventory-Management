import { getAvailableNonExpiredStock } from './batches'
import { getTodayDateInputValue } from './date'

export function getSaleDate(sale) {
  if (sale.soldAt) {
    const soldAt = sale.soldAt instanceof Date ? sale.soldAt : new Date(sale.soldAt)
    if (!Number.isNaN(soldAt.getTime())) return soldAt
  }
  if (sale.createdAt?.toDate) return sale.createdAt.toDate()
  if (sale.createdAt) {
    const createdAt = sale.createdAt instanceof Date
      ? sale.createdAt
      : new Date(sale.createdAt)
    if (!Number.isNaN(createdAt.getTime())) return createdAt
  }
  return null
}

export function getLastThirtyDaysUnitsByProduct(sales, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const from = new Date(today)
  from.setDate(from.getDate() - 29)
  const fromKey = getTodayDateInputValue(from)
  const toKey = getTodayDateInputValue(today)
  const totals = new Map()

  sales.forEach((sale) => {
    const saleDate = getSaleDate(sale)
    if (!saleDate) return
    const saleDateKey = getTodayDateInputValue(saleDate)
    if (saleDateKey < fromKey || saleDateKey > toKey) return

    const key = sale.productId || sale.sku || sale.name
    if (!key) return
    totals.set(key, (totals.get(key) || 0) + (Number(sale.quantity) || 0))
  })

  return totals
}

export function getStockForecast(product, unitsSoldLastThirtyDays, now = new Date()) {
  const stock = getAvailableNonExpiredStock(product, getTodayDateInputValue(now))
  const averageDailySales = unitsSoldLastThirtyDays / 30

  if (stock <= 0) {
    return { stock, averageDailySales, daysLeft: 0 }
  }
  if (averageDailySales <= 0) {
    return { stock, averageDailySales, daysLeft: null }
  }

  return {
    stock,
    averageDailySales,
    daysLeft: Math.ceil(stock / averageDailySales),
  }
}
