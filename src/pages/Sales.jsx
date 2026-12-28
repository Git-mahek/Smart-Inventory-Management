import { useEffect, useState } from 'react'
import { useAuth } from '../context/useAuth'
import { listenToProducts, listenToSales, recordSale } from '../services/firestore'
import { getAvailableNonExpiredStock } from '../utils/batches'
import { formatCurrency, formatSaleDateTime } from '../utils/date'

export default function Sales() {
  const [products, setProducts] = useState([])
  const [sales, setSales] = useState([])
  const [selectedProductId, setSelectedProductId] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [loadingSales, setLoadingSales] = useState(true)
  const [productsError, setProductsError] = useState('')
  const [salesError, setSalesError] = useState('')
  const [formError, setFormError] = useState('')
  const [formSuccess, setFormSuccess] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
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

  const selectedProduct = products.find((product) => product.id === selectedProductId) ?? null
  const availableStock = selectedProduct ? getAvailableNonExpiredStock(selectedProduct) : 0
  const sellingPrice = selectedProduct && typeof selectedProduct.sellingPrice === 'number'
    ? selectedProduct.sellingPrice
    : 0

  const parsedQuantity = Number(quantity)
  const isWholePositive = quantity !== '' && Number.isInteger(parsedQuantity) && parsedQuantity >= 1
  const totalAmount = selectedProduct && isWholePositive
    ? Number((parsedQuantity * sellingPrice).toFixed(2))
    : null

  function handleProductChange(event) {
    setSelectedProductId(event.target.value)
    setQuantity('1')
    setFormError('')
    setFormSuccess('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (isSubmitting) return

    setFormError('')
    setFormSuccess('')

    if (!selectedProduct) {
      setFormError('Select a product to record a sale.')
      return
    }

    if (availableStock <= 0) {
      setFormError(`${selectedProduct.name} has no non-expired stock available.`)
      return
    }

    if (!isWholePositive) {
      setFormError('Quantity must be a whole number of at least 1.')
      return
    }

    if (parsedQuantity > availableStock) {
      setFormError(`Quantity cannot exceed available non-expired stock (${availableStock}).`)
      return
    }

    setIsSubmitting(true)

    try {
      await recordSale({
        productId: selectedProduct.id,
        quantity: parsedQuantity,
      }, user)
      setFormSuccess(
        `Recorded sale: ${parsedQuantity} × ${selectedProduct.name} (${formatCurrency(totalAmount)}).`,
      )
      setQuantity('1')
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to record sale.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="inventory-page">
      <header className="inventory-header">
        <div>
          <h1>Sales</h1>
          <p>Record counter sales and review recent transactions.</p>
        </div>
      </header>

      <form className="product-form" aria-label="Record sale form" onSubmit={handleSubmit}>
        <h2 className="product-form-title">Record a sale</h2>
        {productsError && (
          <p className="inventory-feedback error" role="alert">
            Unable to load products: {productsError}
          </p>
        )}
        {formError && <p className="inventory-feedback error" role="alert">{formError}</p>}
        {formSuccess && <p className="inventory-feedback success" role="status">{formSuccess}</p>}

        {loadingProducts ? (
          <p role="status">Loading products...</p>
        ) : products.length === 0 ? (
          <p className="inventory-empty">Add products in Inventory before recording a sale.</p>
        ) : (
          <>
            <div className="product-form-fields">
              <label>
                Product
                <select
                  value={selectedProductId}
                  onChange={handleProductChange}
                  required
                >
                  <option value="" disabled>Select product</option>
                  {products.map((product) => {
                    const nonExpired = getAvailableNonExpiredStock(product)
                    return (
                      <option key={product.id} value={product.id}>
                        {product.name}{product.sku ? ` (${product.sku})` : ''} — Available: {nonExpired}
                      </option>
                    )
                  })}
                </select>
              </label>
              <label>
                Quantity
                <input
                  type="number"
                  min="1"
                  max={availableStock > 0 ? availableStock : undefined}
                  step="1"
                  value={quantity}
                  onChange={(event) => {
                    setQuantity(event.target.value)
                    setFormError('')
                    setFormSuccess('')
                  }}
                  required
                />
              </label>
            </div>

            {selectedProduct && (
              <div className="sales-summary" aria-live="polite">
                <div className="sales-summary-item">
                  <span>Available non-expired stock</span>
                  <strong>{availableStock}</strong>
                </div>
                <div className="sales-summary-item">
                  <span>Selling price</span>
                  <strong>{formatCurrency(sellingPrice)}</strong>
                </div>
                <div className="sales-summary-item">
                  <span>Total amount</span>
                  <strong>{totalAmount !== null ? formatCurrency(totalAmount) : '—'}</strong>
                </div>
              </div>
            )}

            <div className="product-form-actions">
              <button
                type="submit"
                className="inventory-primary-button"
                disabled={isSubmitting || !selectedProduct || availableStock <= 0}
              >
                {isSubmitting ? 'Recording...' : 'Record sale'}
              </button>
            </div>
          </>
        )}
      </form>

      <div className="inventory-list">
        <div className="inventory-list-header">
          <h2>Sales history</h2>
        </div>

        {loadingSales ? (
          <p role="status">Loading sales history...</p>
        ) : salesError ? (
          <p className="inventory-feedback error" role="alert">
            Unable to load sales history: {salesError}
          </p>
        ) : sales.length === 0 ? (
          <p className="inventory-empty">No sales recorded yet.</p>
        ) : (
          <div className="inventory-table-wrap">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Product</th>
                  <th scope="col">Quantity</th>
                  <th scope="col">Price</th>
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((sale) => (
                  <tr key={sale.id}>
                    <td>{formatSaleDateTime(sale.createdAt, sale.soldAt)}</td>
                    <td>
                      <div className="inventory-product-cell">
                        <span className="inventory-product-name">{sale.name || '—'}</span>
                        {sale.sku && <span className="sales-sku-tag">{sale.sku}</span>}
                      </div>
                    </td>
                    <td>{sale.quantity}</td>
                    <td>{formatCurrency(sale.sellingPrice)}</td>
                    <td><strong>{formatCurrency(sale.total)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
