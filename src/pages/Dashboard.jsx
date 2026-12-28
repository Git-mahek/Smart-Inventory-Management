import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AlertBadge from '../components/AlertBadge'
import { useAuth } from '../context/useAuth'
import { listenToProducts, listenToSales } from '../services/firestore'
import {
  getAvailableNonExpiredStock,
  getBatchStatus,
  normalizeProductBatches,
  sortBatchesByEarliestExpiry,
} from '../utils/batches'
import {
  formatCurrency,
  formatDisplayDate,
  formatSaleDateTime,
  getTodayDateInputValue,
} from '../utils/date'
import {
  getLastThirtyDaysUnitsByProduct,
  getStockForecast,
} from '../utils/stockForecast'

function getLowStockEntry(product, today) {
  const nonExpiredStock = getAvailableNonExpiredStock(product, today)
  const reorderLevel = typeof product.reorderLevel === 'number' ? product.reorderLevel : null

  if (nonExpiredStock <= 0) {
    return {
      product,
      nonExpiredStock,
      reorderLevel,
      label: 'Out of stock',
      tone: 'danger',
    }
  }

  if (reorderLevel !== null && nonExpiredStock <= reorderLevel) {
    return {
      product,
      nonExpiredStock,
      reorderLevel,
      label: 'Low stock',
      tone: 'warning',
    }
  }

  return null
}

function isSameLocalDay(createdAt, soldAt, todayDateKey) {
  const raw = createdAt?.toDate ? createdAt.toDate() : (soldAt || createdAt)
  if (!raw) return false
  const parsed = raw instanceof Date ? raw : new Date(raw)
  if (Number.isNaN(parsed.getTime())) return false
  return getTodayDateInputValue(parsed) === todayDateKey
}

export default function Dashboard() {
  const [products, setProducts] = useState([])
  const [sales, setSales] = useState([])
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [loadingSales, setLoadingSales] = useState(true)
  const [now] = useState(() => new Date())
  const [productsError, setProductsError] = useState('')
  const [salesError, setSalesError] = useState('')
  const { user } = useAuth()

  useEffect(() => {
    if (!user) return undefined

    const unsubscribeProducts = listenToProducts(
      user,
      (savedProducts) => {
        setProducts(savedProducts)
        setProductsError('')
        setLoadingProducts(false)
      },
      (error) => {
        setProductsError(error.message)
        setLoadingProducts(false)
      },
    )

    const unsubscribeSales = listenToSales(
      user,
      (savedSales) => {
        setSales(savedSales)
        setSalesError('')
        setLoadingSales(false)
      },
      (error) => {
        setSalesError(error.message)
        setLoadingSales(false)
      },
    )

    return () => {
      unsubscribeProducts()
      unsubscribeSales()
    }
  }, [user])

  const todayKey = getTodayDateInputValue(now)

  const lowStockItems = products
    .map((product) => getLowStockEntry(product, todayKey))
    .filter(Boolean)
    .sort((first, second) => first.nonExpiredStock - second.nonExpiredStock)

  const expiringBatches = sortBatchesByEarliestExpiry(
    products.flatMap((product) => (
      normalizeProductBatches(product)
        .filter((batch) => batch.quantity > 0)
        .map((batch) => {
          const status = getBatchStatus(batch, now)
          return {
            id: `${product.id}-${batch.id}`,
            productName: product.name,
            sku: product.sku || '',
            quantity: batch.quantity,
            expiryDate: batch.expiryDate,
            status,
          }
        })
        .filter((entry) => entry.status.tone === 'danger' || entry.status.tone === 'warning')
    )),
  )

  const unitsSoldLastThirtyDays = getLastThirtyDaysUnitsByProduct(sales, now)
  const runningOutItems = products
    .map((product) => {
      const unitsSold = unitsSoldLastThirtyDays.get(product.id)
        ?? unitsSoldLastThirtyDays.get(product.sku)
        ?? unitsSoldLastThirtyDays.get(product.name)
        ?? 0
      const forecast = getStockForecast(product, unitsSold, now)
      return forecast.daysLeft !== null && forecast.daysLeft <= 7
        ? { product, unitsSold, ...forecast }
        : null
    })
    .filter(Boolean)
    .sort((first, second) => {
      if (first.daysLeft !== second.daysLeft) return first.daysLeft - second.daysLeft
      return first.product.name.localeCompare(second.product.name)
    })

  const todaysSales = sales.filter((sale) => isSameLocalDay(sale.createdAt, sale.soldAt, todayKey))
  const todaysSalesTotal = todaysSales.reduce(
    (sum, sale) => sum + (Number(sale.total) || 0),
    0,
  )
  const recentSales = sales.slice(0, 5)

  return (
    <section className="inventory-page">
      <header className="inventory-header">
        <div>
          <h1>Dashboard</h1>
          <p>Live overview of stock health, expiry alerts, and today&apos;s sales.</p>
        </div>
      </header>

      {(productsError || salesError) && (
        <p className="inventory-feedback error" role="alert">
          {productsError || salesError}
        </p>
      )}

      <div className="dashboard-cards">
        <article className="dashboard-card">
          <span className="dashboard-card-label">Total products</span>
          <strong className="dashboard-card-value">
            {loadingProducts ? '…' : products.length}
          </strong>
        </article>
        <article className="dashboard-card">
          <span className="dashboard-card-label">Today&apos;s sales</span>
          <strong className="dashboard-card-value">
            {loadingSales ? '…' : formatCurrency(todaysSalesTotal)}
          </strong>
          {!loadingSales && (
            <span className="dashboard-card-sub">
              {todaysSales.length} {todaysSales.length === 1 ? 'sale' : 'sales'} today
            </span>
          )}
        </article>
        <article className="dashboard-card">
          <span className="dashboard-card-label">Low stock</span>
          <strong className="dashboard-card-value">
            {loadingProducts ? '…' : lowStockItems.length}
          </strong>
        </article>
        <article className="dashboard-card">
          <span className="dashboard-card-label">Expiring soon</span>
          <strong className="dashboard-card-value">
            {loadingProducts ? '…' : expiringBatches.length}
          </strong>
        </article>
      </div>

      <div className="dashboard-grid">
        <section className="inventory-list" aria-labelledby="dashboard-low-stock">
          <div className="inventory-list-header">
            <h2 id="dashboard-low-stock">Low-stock &amp; out-of-stock</h2>
            <Link to="/inventory" className="dashboard-link">Manage inventory</Link>
          </div>
          {loadingProducts ? (
            <p role="status">Loading stock alerts...</p>
          ) : lowStockItems.length === 0 ? (
            <p className="inventory-empty">All products have healthy non-expired stock.</p>
          ) : (
            <div className="inventory-table-wrap">
              <table className="inventory-table">
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Non-expired</th>
                    <th scope="col">Reorder</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStockItems.map((item) => (
                    <tr key={item.product.id}>
                      <td>
                        <div className="inventory-product-cell">
                          <span className="inventory-product-name">{item.product.name}</span>
                          {item.product.sku && <span className="sales-sku-tag">{item.product.sku}</span>}
                        </div>
                      </td>
                      <td>{item.nonExpiredStock}</td>
                      <td>{item.reorderLevel ?? '—'}</td>
                      <td>
                        <AlertBadge tone={item.tone}>{item.label}</AlertBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="inventory-list" aria-labelledby="dashboard-expiry">
          <div className="inventory-list-header">
            <h2 id="dashboard-expiry">Expiry watch (30 days)</h2>
            <Link to="/inventory" className="dashboard-link">View batches</Link>
          </div>
          {loadingProducts ? (
            <p role="status">Loading expiry alerts...</p>
          ) : expiringBatches.length === 0 ? (
            <p className="inventory-empty">No batches expired or expiring within 30 days.</p>
          ) : (
            <div className="inventory-table-wrap">
              <table className="inventory-table">
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Qty</th>
                    <th scope="col">Expiry</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {expiringBatches.map((batch) => (
                    <tr key={batch.id}>
                      <td>
                        <div className="inventory-product-cell">
                          <span className="inventory-product-name">{batch.productName}</span>
                          {batch.sku && <span className="sales-sku-tag">{batch.sku}</span>}
                        </div>
                      </td>
                      <td>{batch.quantity}</td>
                      <td>{formatDisplayDate(batch.expiryDate)}</td>
                      <td>
                        <AlertBadge tone={batch.status.tone}>{batch.status.label}</AlertBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="inventory-list dashboard-recent-sales" aria-labelledby="dashboard-running-out">
        <div className="inventory-list-header">
          <h2 id="dashboard-running-out">Running out soon</h2>
          <Link to="/inventory" className="dashboard-link">Manage inventory</Link>
        </div>
        {loadingProducts || loadingSales ? (
          <p role="status">Loading stock forecasts...</p>
        ) : runningOutItems.length === 0 ? (
          <p className="inventory-empty">No products are expected to run out within 7 days.</p>
        ) : (
          <div className="inventory-table-wrap">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Non-expired stock</th>
                  <th scope="col">Avg. daily sales</th>
                  <th scope="col">Days left</th>
                </tr>
              </thead>
              <tbody>
                {runningOutItems.map((item) => (
                  <tr key={item.product.id}>
                    <td>
                      <div className="inventory-product-cell">
                        <span className="inventory-product-name">{item.product.name}</span>
                        {item.product.sku && <span className="sales-sku-tag">{item.product.sku}</span>}
                      </div>
                    </td>
                    <td>{item.stock}</td>
                    <td>{item.averageDailySales.toFixed(1)}</td>
                    <td>
                      <AlertBadge tone={item.daysLeft <= 3 ? 'danger' : 'warning'}>
                        ~{item.daysLeft} {item.daysLeft === 1 ? 'day' : 'days'} left
                      </AlertBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="inventory-list dashboard-recent-sales" aria-labelledby="dashboard-recent-sales">
        <div className="inventory-list-header">
          <h2 id="dashboard-recent-sales">Recent sales</h2>
          <Link to="/sales" className="dashboard-link">Go to sales</Link>
        </div>
        {loadingSales ? (
          <p role="status">Loading recent sales...</p>
        ) : recentSales.length === 0 ? (
          <p className="inventory-empty">No sales recorded yet.</p>
        ) : (
          <div className="inventory-table-wrap">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Product</th>
                  <th scope="col">Quantity</th>
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {recentSales.map((sale) => (
                  <tr key={sale.id}>
                    <td>{formatSaleDateTime(sale.createdAt, sale.soldAt)}</td>
                    <td>
                      <div className="inventory-product-cell">
                        <span className="inventory-product-name">{sale.name || '—'}</span>
                        {sale.sku && <span className="sales-sku-tag">{sale.sku}</span>}
                      </div>
                    </td>
                    <td>{sale.quantity}</td>
                    <td><strong>{formatCurrency(sale.total)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  )
}
