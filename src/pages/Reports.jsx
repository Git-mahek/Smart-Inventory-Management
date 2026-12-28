import { useEffect, useState } from 'react'
import { useAuth } from '../context/useAuth'
import { listenToSales } from '../services/firestore'
import { formatCurrency, getTodayDateInputValue } from '../utils/date'

function getLastThirtyDaysRange() {
  const today = new Date()
  const from = new Date(today)
  from.setDate(from.getDate() - 29)
  return {
    from: getTodayDateInputValue(from),
    to: getTodayDateInputValue(today),
  }
}

function getSaleDate(sale) {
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

function roundCurrency(value) {
  return Number((value || 0).toFixed(2))
}

export default function Reports() {
  const defaultRange = getLastThirtyDaysRange()
  const [sales, setSales] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [fromDate, setFromDate] = useState(defaultRange.from)
  const [toDate, setToDate] = useState(defaultRange.to)
  const { user } = useAuth()

  useEffect(() => {
    if (!user) return undefined

    const unsubscribe = listenToSales(
      user,
      (savedSales) => {
        setSales(savedSales)
        setError('')
        setLoading(false)
      },
      (snapshotError) => {
        setError(snapshotError.message)
        setLoading(false)
      },
    )

    return unsubscribe
  }, [user])

  const invalidRange = Boolean(fromDate && toDate && fromDate > toDate)
  const filteredSales = invalidRange
    ? []
    : sales.filter((sale) => {
        const saleDate = getSaleDate(sale)
        if (!saleDate) return false
        const saleDateKey = getTodayDateInputValue(saleDate)
        return (!fromDate || saleDateKey >= fromDate) && (!toDate || saleDateKey <= toDate)
      })

  const revenue = roundCurrency(filteredSales.reduce(
    (sum, sale) => sum + (Number(sale.total) || 0),
    0,
  ))
  const cost = roundCurrency(filteredSales.reduce((saleSum, sale) => {
    const batchesCost = Array.isArray(sale.batchesUsed)
      ? sale.batchesUsed.reduce((batchSum, batch) => (
          batchSum + (Number(batch.quantity) || 0) * (Number(batch.costPrice) || 0)
        ), 0)
      : 0
    return saleSum + batchesCost
  }, 0))
  const profit = roundCurrency(revenue - cost)
  const unitsSold = filteredSales.reduce(
    (sum, sale) => sum + (Number(sale.quantity) || 0),
    0,
  )

  const productRows = filteredSales.reduce((rows, sale) => {
    const key = sale.productId || sale.sku || sale.name || 'unknown'
    const existing = rows.get(key)
    const saleRevenue = Number(sale.total) || 0
    const saleCost = Array.isArray(sale.batchesUsed)
      ? sale.batchesUsed.reduce((sum, batch) => (
          sum + (Number(batch.quantity) || 0) * (Number(batch.costPrice) || 0)
        ), 0)
      : 0

    if (existing) {
      existing.units += Number(sale.quantity) || 0
      existing.revenue += saleRevenue
      existing.cost += saleCost
    } else {
      rows.set(key, {
        key,
        name: sale.name || '—',
        sku: sale.sku || '',
        units: Number(sale.quantity) || 0,
        revenue: saleRevenue,
        cost: saleCost,
      })
    }
    return rows
  }, new Map())

  const productTableRows = Array.from(productRows.values())
    .map((row) => ({
      ...row,
      revenue: roundCurrency(row.revenue),
      profit: roundCurrency(row.revenue - row.cost),
    }))
    .sort((first, second) => second.revenue - first.revenue)

  return (
    <section className="inventory-page reports-page">
      <header className="inventory-header">
        <div>
          <h1>Reports</h1>
          <p>Review sales performance for a selected date range.</p>
        </div>
      </header>

      <div className="report-range-card" aria-label="Report date range">
        <label>
          From
          <input
            type="date"
            value={fromDate}
            max={toDate || undefined}
            onChange={(event) => setFromDate(event.target.value)}
          />
        </label>
        <label>
          To
          <input
            type="date"
            value={toDate}
            min={fromDate || undefined}
            onChange={(event) => setToDate(event.target.value)}
          />
        </label>
      </div>

      {error && (
        <p className="inventory-feedback error" role="alert">
          Unable to load sales for this report: {error}
        </p>
      )}
      {invalidRange && (
        <p className="inventory-feedback error" role="alert">
          The From date cannot be after the To date.
        </p>
      )}

      {loading ? (
        <p role="status">Loading report...</p>
      ) : (
        <>
          <div className="dashboard-cards report-summary-cards">
            <article className="dashboard-card">
              <span className="dashboard-card-label">Total revenue</span>
              <strong className="dashboard-card-value">{formatCurrency(revenue)}</strong>
            </article>
            <article className="dashboard-card">
              <span className="dashboard-card-label">Cost of goods sold</span>
              <strong className="dashboard-card-value">{formatCurrency(cost)}</strong>
            </article>
            <article className="dashboard-card">
              <span className="dashboard-card-label">Profit</span>
              <strong className="dashboard-card-value">{formatCurrency(profit)}</strong>
            </article>
            <article className="dashboard-card">
              <span className="dashboard-card-label">Units sold</span>
              <strong className="dashboard-card-value">{unitsSold}</strong>
            </article>
          </div>

          <section className="inventory-list" aria-labelledby="report-products">
            <div className="inventory-list-header">
              <h2 id="report-products">Product performance</h2>
            </div>

            {filteredSales.length === 0 ? (
              <p className="inventory-empty">No sales in this period</p>
            ) : (
              <div className="inventory-table-wrap">
                <table className="inventory-table">
                  <thead>
                    <tr>
                      <th scope="col">Product</th>
                      <th scope="col">Units sold</th>
                      <th scope="col">Revenue</th>
                      <th scope="col">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productTableRows.map((row) => (
                      <tr key={row.key}>
                        <td>
                          <div className="inventory-product-cell">
                            <span className="inventory-product-name">{row.name}</span>
                            {row.sku && <span className="sales-sku-tag">{row.sku}</span>}
                          </div>
                        </td>
                        <td>{row.units}</td>
                        <td>{formatCurrency(row.revenue)}</td>
                        <td><strong>{formatCurrency(row.profit)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </section>
  )
}
