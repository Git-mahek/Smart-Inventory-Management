import { Fragment, useEffect, useState } from 'react'
import AlertBadge from '../components/AlertBadge'
import ProductForm from '../components/ProductForm'
import { useAuth } from '../context/useAuth'
import {
  addProductBatch,
  deleteProduct,
  listenToProducts,
  listenToSales,
  saveProduct,
  updateProduct,
} from '../services/firestore'
import {
  getAvailableNonExpiredStock,
  getBatchStatus,
  normalizeProductBatches,
  sortBatchesByEarliestExpiry,
} from '../utils/batches'
import { formatCurrency, formatDisplayDate } from '../utils/date'
import {
  getLastThirtyDaysUnitsByProduct,
  getStockForecast,
} from '../utils/stockForecast'

function getStockStatus(product) {
  const quantity = getAvailableNonExpiredStock(product)
  if (quantity <= 0) {
    return { label: 'Out of stock', tone: 'danger', isLow: true }
  }
  if (typeof product.reorderLevel === 'number' && quantity <= product.reorderLevel) {
    return { label: 'Low stock', tone: 'warning', isLow: true }
  }
  return { label: 'In stock', tone: 'ok', isLow: false }
}

export default function Inventory() {
  const [products, setProducts] = useState([])
  const [sales, setSales] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [stockFilter, setStockFilter] = useState('all')
  const [expandedProductId, setExpandedProductId] = useState(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const { user } = useAuth()

  useEffect(() => {
    if (!user) return undefined

    const unsubscribeProducts = listenToProducts(
      user,
      (savedProducts) => {
        setProducts(savedProducts)
        setError('')
        setLoading(false)
      },
      (listenerError) => {
        setError(listenerError.message)
        setLoading(false)
      },
    )

    const unsubscribeSales = listenToSales(
      user,
      (savedSales) => setSales(savedSales),
      (listenerError) => setError((current) => current || listenerError.message),
    )

    return () => {
      unsubscribeProducts()
      unsubscribeSales()
    }
  }, [user])

  function closeForm() {
    setIsFormOpen(false)
    setEditingProduct(null)
  }

  function handleToggleAddForm() {
    setActionError('')
    if (isFormOpen) {
      closeForm()
      return
    }
    setEditingProduct(null)
    setIsFormOpen(true)
  }

  function handleStartEdit(product) {
    setActionError('')
    setEditingProduct(product)
    setIsFormOpen(true)
  }

  async function handleSaveProduct(productData) {
    if (editingProduct) {
      await updateProduct(editingProduct.id, productData, user)
    } else {
      await saveProduct(productData, user)
    }
    closeForm()
  }

  async function handleAddBatch(productId, batchData) {
    await addProductBatch(productId, batchData)
    closeForm()
  }

  async function handleDeleteProduct(product) {
    const confirmed = window.confirm(`Delete "${product.name}" from inventory?`)
    if (!confirmed) return

    setActionError('')
    setDeletingId(product.id)

    try {
      await deleteProduct(product.id)
      if (editingProduct?.id === product.id) {
        closeForm()
      }
      if (expandedProductId === product.id) {
        setExpandedProductId(null)
      }
    } catch (deleteError) {
      setActionError(deleteError instanceof Error ? deleteError.message : 'Unable to delete product.')
    } finally {
      setDeletingId(null)
    }
  }

  const categories = [...new Set(
    products.map((product) => product.category).filter(Boolean),
  )].sort((a, b) => a.localeCompare(b))

  const unitsSoldLastThirtyDays = getLastThirtyDaysUnitsByProduct(sales)
  const normalizedQuery = searchQuery.trim().toLowerCase()
  const lowStockCount = products.filter((product) => getStockStatus(product).isLow).length

  const filteredProducts = products.filter((product) => {
    const status = getStockStatus(product)
    if (categoryFilter !== 'all' && product.category !== categoryFilter) {
      return false
    }
    if (stockFilter === 'low' && !status.isLow) {
      return false
    }
    if (!normalizedQuery) return true

    const searchableText = [product.name, product.sku, product.category]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return searchableText.includes(normalizedQuery)
  })

  const hasActiveFilters = Boolean(normalizedQuery)
    || categoryFilter !== 'all'
    || stockFilter !== 'all'

  function clearFilters() {
    setSearchQuery('')
    setCategoryFilter('all')
    setStockFilter('all')
  }

  return (
    <section className="inventory-page">
      <header className="inventory-header">
        <div>
          <h1>Inventory</h1>
          <p>Manage your products and expiry dates.</p>
        </div>
        <button
          type="button"
          className="inventory-primary-button"
          aria-expanded={isFormOpen}
          onClick={handleToggleAddForm}
        >
          {isFormOpen ? 'Cancel' : '+ Add product'}
        </button>
      </header>

      {isFormOpen && (
        <ProductForm
          key={editingProduct?.id ?? 'new'}
          initialProduct={editingProduct}
          existingProducts={products}
          onSubmit={handleSaveProduct}
          onAddBatch={handleAddBatch}
          onCancel={closeForm}
        />
      )}

      <div className="inventory-list">
        <div className="inventory-list-header">
          <h2>Products</h2>
          {lowStockCount > 0 && (
            <div className="inventory-low-stock-summary" role="status">
              <AlertBadge tone="warning">
                {lowStockCount} {lowStockCount === 1 ? 'item needs restock' : 'items need restock'}
              </AlertBadge>
            </div>
          )}
        </div>

        {products.length > 0 && (
          <div className="inventory-filters" role="search" aria-label="Filter inventory">
            <input
              type="search"
              className="inventory-search-input"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search by product name, SKU, or category..."
              aria-label="Search products"
            />
            <select
              className="inventory-filter-select"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              aria-label="Filter by category"
            >
              <option value="all">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
            <select
              className="inventory-filter-select"
              value={stockFilter}
              onChange={(event) => setStockFilter(event.target.value)}
              aria-label="Filter by stock status"
            >
              <option value="all">All stock</option>
              <option value="low">Low & out of stock</option>
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                className="inventory-secondary-button inventory-clear-filters"
                onClick={clearFilters}
              >
                Clear
              </button>
            )}
          </div>
        )}

        {actionError && <p className="inventory-feedback error" role="alert">{actionError}</p>}
        {loading ? (
          <p role="status">Loading products...</p>
        ) : error ? (
          <p className="inventory-feedback error" role="alert">Unable to load products: {error}</p>
        ) : products.length === 0 ? (
          <p className="inventory-empty">No products added yet.</p>
        ) : filteredProducts.length === 0 ? (
          <p className="inventory-empty">No products match your search or filters.</p>
        ) : (
          <div className="inventory-table-wrap">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th scope="col">SKU</th>
                  <th scope="col">Product</th>
                  <th scope="col">Category</th>
                  <th scope="col">Quantity</th>
                  <th scope="col">Reorder level</th>
                  <th scope="col">Stock status</th>
                  <th scope="col">Cost price</th>
                  <th scope="col">Selling price</th>
                  <th scope="col">Expiry date</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((product) => {
                  const isDeleting = deletingId === product.id
                  const stockStatus = getStockStatus(product)
                  const forecastUnits = unitsSoldLastThirtyDays.get(product.id)
                    ?? unitsSoldLastThirtyDays.get(product.sku)
                    ?? unitsSoldLastThirtyDays.get(product.name)
                    ?? 0
                  const forecast = getStockForecast(product, forecastUnits)
                  const showDaysLeft = forecast.daysLeft !== null && forecast.daysLeft <= 7
                  const sortedBatches = sortBatchesByEarliestExpiry(
                    normalizeProductBatches(product).filter((batch) => batch.quantity > 0),
                  )
                  const hasBatches = sortedBatches.length > 0
                  const isExpanded = expandedProductId === product.id
                  const rowClasses = [
                    stockStatus.isLow ? `inventory-row-${stockStatus.tone}` : '',
                    hasBatches && isExpanded ? 'inventory-row-expanded' : '',
                  ].filter(Boolean).join(' ')

                  return (
                    <Fragment key={product.id}>
                      <tr className={rowClasses || undefined}>
                        <td>{product.sku || '—'}</td>
                        <td>
                          <div className="inventory-product-cell">
                            <span className="inventory-product-name">{product.name}</span>
                            {hasBatches && (
                              <button
                                type="button"
                                className={`batch-chevron-button ${isExpanded ? 'is-expanded' : ''}`}
                                aria-expanded={isExpanded}
                                aria-label={isExpanded
                                  ? `Hide batches for ${product.name}`
                                  : `Show batches for ${product.name}`}
                                title={`${sortedBatches.length} ${sortedBatches.length === 1 ? 'batch' : 'batches'}`}
                                onClick={() => setExpandedProductId(isExpanded ? null : product.id)}
                              >
                                {sortedBatches.length > 1 && (
                                  <span className="batch-count-pill">{sortedBatches.length}</span>
                                )}
                                <svg viewBox="0 0 16 16" aria-hidden="true">
                                  <path d="M4 6l4 4 4-4" />
                                </svg>
                              </button>
                            )}
                          </div>
                        </td>
                        <td>{product.category || '—'}</td>
                        <td>{product.quantity}</td>
                        <td>{product.reorderLevel ?? '—'}</td>
                        <td>
                          <div className="inventory-stock-status">
                            <AlertBadge tone={stockStatus.tone}>{stockStatus.label}</AlertBadge>
                            {showDaysLeft && (
                              <span className="stock-days-left">
                                ~{forecast.daysLeft} {forecast.daysLeft === 1 ? 'day' : 'days'} left
                              </span>
                            )}
                          </div>
                        </td>
                        <td>{formatCurrency(product.costPrice)}</td>
                        <td>{formatCurrency(product.sellingPrice)}</td>
                        <td>{formatDisplayDate(product.expiryDate)}</td>
                        <td>
                          <div className="inventory-actions">
                            <button
                              type="button"
                              className="inventory-secondary-button inventory-row-button"
                              onClick={() => handleStartEdit(product)}
                              disabled={isDeleting}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="inventory-danger-button inventory-row-button"
                              onClick={() => handleDeleteProduct(product)}
                              disabled={isDeleting}
                            >
                              {isDeleting ? 'Deleting...' : 'Delete'}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {hasBatches && isExpanded && (
                        <tr className="batch-detail-row">
                          <td colSpan={10}>
                            <div className="batch-subtable-wrap">
                              <table
                                className="batch-subtable"
                                aria-label={`Batches for ${product.name}`}
                              >
                                <thead>
                                  <tr>
                                    <th scope="col">Batch</th>
                                    <th scope="col">Qty</th>
                                    <th scope="col">Cost</th>
                                    <th scope="col">Expiry</th>
                                    <th scope="col">Status</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {sortedBatches.map((batch, index) => {
                                    const batchStatus = getBatchStatus(batch)
                                    return (
                                      <tr key={batch.id || index}>
                                        <td data-label="Batch">Batch {index + 1}</td>
                                        <td data-label="Qty">{batch.quantity}</td>
                                        <td data-label="Cost">{formatCurrency(batch.costPrice)}</td>
                                        <td data-label="Expiry">
                                          {formatDisplayDate(batch.expiryDate)}
                                        </td>
                                        <td data-label="Status">
                                          <AlertBadge tone={batchStatus.tone}>
                                            {batchStatus.label}
                                          </AlertBadge>
                                        </td>
                                      </tr>
                                    )
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
