import { useState } from 'react'
import { normalizeProductBatches } from '../utils/batches'
import { getTodayDateInputValue } from '../utils/date'

const PRODUCT_CATEGORIES = [
  'Beverages',
  'Bakery & Pastries',
  'Dairy & Chilled',
  'Snacks & Packaged',
  'Pantry & Dry Goods',
  'Fresh Produce',
  'Household & Supplies',
  'Other',
]

function toInputValue(value, fallback = '') {
  return value === undefined || value === null ? fallback : String(value)
}

function validateWholeNumber(value, min, label) {
  const parsed = Number(value)
  if (value === '' || !Number.isInteger(parsed) || parsed < min) {
    return `${label} must be a whole number of ${min} or more.`
  }
  return null
}

function validateNonNegativePrice(value, label) {
  const parsed = Number(value)
  if (value === '' || !Number.isFinite(parsed) || parsed < 0) {
    return `${label} must be 0 or more.`
  }
  return null
}

function validateExpiryDate(expiryDate, allowedPastDate = null) {
  const currentToday = getTodayDateInputValue()
  if (!expiryDate || (expiryDate < currentToday && expiryDate !== allowedPastDate)) {
    return 'Expiry date cannot be in the past.'
  }
  return null
}

function validateProductFields({
  name,
  sku,
  category,
  sellingPrice,
  reorderLevel,
  batches,
  isEditing,
  initialProduct,
  existingProducts,
}) {
  const trimmedName = name.trim()
  if (!trimmedName) return 'Product name is required.'

  const trimmedSku = sku.trim()
  if (!trimmedSku) return 'SKU is required.'

  const normalizedSku = trimmedSku.toLowerCase()
  const duplicateSku = existingProducts.some((product) => (
    product.id !== initialProduct?.id
    && typeof product.sku === 'string'
    && product.sku.trim().toLowerCase() === normalizedSku
  ))
  if (duplicateSku) {
    return `SKU "${trimmedSku}" already exists. Enter a unique SKU.`
  }

  if (!category) return 'Select a category.'

  const reorderError = validateWholeNumber(reorderLevel, 0, 'Reorder level')
  if (reorderError) return reorderError

  const sellingError = validateNonNegativePrice(sellingPrice, 'Selling price')
  if (sellingError) return sellingError

  const originalBatches = isEditing ? normalizeProductBatches(initialProduct) : []
  for (let index = 0; index < batches.length; index += 1) {
    const batch = batches[index]
    const prefix = batches.length > 1 ? `Batch ${index + 1} ` : ''
    const qtyError = validateWholeNumber(batch.quantity, isEditing ? 0 : 1, `${prefix}Quantity`)
    if (qtyError) return qtyError

    const costError = validateNonNegativePrice(batch.costPrice, `${prefix}Cost price`)
    if (costError) return costError

    const originalExpiry = isEditing
      ? (originalBatches[index]?.expiryDate ?? initialProduct?.expiryDate ?? null)
      : null
    const allowEmptyOutOfStockExpiry = isEditing
      && Number(batch.quantity) === 0
      && !batch.expiryDate
      && !originalExpiry
    if (!allowEmptyOutOfStockExpiry) {
      const expiryError = validateExpiryDate(batch.expiryDate, originalExpiry)
      if (expiryError) {
        return batches.length > 1 ? `Batch ${index + 1}: ${expiryError}` : expiryError
      }
    }
  }

  return null
}

function validateBatchFields({ selectedProductId, quantity, costPrice, expiryDate }) {
  if (!selectedProductId) return 'Select an existing product.'

  return (
    validateWholeNumber(quantity, 1, 'Quantity')
    ?? validateNonNegativePrice(costPrice, 'Cost price')
    ?? validateExpiryDate(expiryDate)
  )
}

export default function ProductForm({
  initialProduct = null,
  existingProducts = [],
  onSubmit,
  onAddBatch,
  onCancel,
}) {
  const isEditing = Boolean(initialProduct)
  const today = getTodayDateInputValue()
  const initialBatches = isEditing
    ? normalizeProductBatches(initialProduct).map((batch) => ({
        ...batch,
        quantity: toInputValue(batch.quantity, '0'),
        costPrice: toInputValue(batch.costPrice),
      }))
    : []

  const [entryMode, setEntryMode] = useState('new')
  const [name, setName] = useState(initialProduct?.name ?? '')
  const [sku, setSku] = useState(initialProduct?.sku ?? '')
  const [category, setCategory] = useState(initialProduct?.category ?? '')
  const [quantity, setQuantity] = useState(toInputValue(initialProduct?.quantity, '1'))
  const [costPrice, setCostPrice] = useState(toInputValue(initialProduct?.costPrice))
  const [sellingPrice, setSellingPrice] = useState(toInputValue(initialProduct?.sellingPrice))
  const [reorderLevel, setReorderLevel] = useState(toInputValue(initialProduct?.reorderLevel, '0'))
  const [expiryDate, setExpiryDate] = useState(initialProduct?.expiryDate ?? '')
  const [batches, setBatches] = useState(initialBatches)

  const [selectedProductId, setSelectedProductId] = useState('')
  const [batchQuantity, setBatchQuantity] = useState('1')
  const [batchCostPrice, setBatchCostPrice] = useState('')
  const [batchExpiryDate, setBatchExpiryDate] = useState('')

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const isBatchMode = !isEditing && entryMode === 'batch'
  const isMultiBatchEdit = isEditing && batches.length > 1

  const categoryOptions = category && !PRODUCT_CATEGORIES.includes(category)
    ? [category, ...PRODUCT_CATEGORIES]
    : PRODUCT_CATEGORIES

  const minSingleExpiryDate = isEditing && initialProduct.expiryDate && initialProduct.expiryDate < today
    ? undefined
    : today

  function handleModeChange(mode) {
    setEntryMode(mode)
    setErrorMessage('')
  }

  function handleBatchFieldChange(batchId, field, value) {
    setBatches((current) => current.map((batch) => (
      batch.id === batchId ? { ...batch, [field]: value } : batch
    )))
  }

  function handleRemoveBatch(batchId) {
    setBatches((current) => (current.length > 1 ? current.filter((b) => b.id !== batchId) : current))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (isSubmitting) return

    if (isBatchMode) {
      const batchError = validateBatchFields({
        selectedProductId,
        quantity: batchQuantity,
        costPrice: batchCostPrice,
        expiryDate: batchExpiryDate,
      })
      if (batchError) {
        setErrorMessage(batchError)
        return
      }

      setIsSubmitting(true)
      setErrorMessage('')

      try {
        await onAddBatch(selectedProductId, {
          quantity: Number(batchQuantity),
          costPrice: Number(batchCostPrice),
          expiryDate: batchExpiryDate,
        })
        setSelectedProductId('')
        setBatchQuantity('1')
        setBatchCostPrice('')
        setBatchExpiryDate('')
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : 'Unable to add batch.')
      } finally {
        setIsSubmitting(false)
      }
      return
    }

    const effectiveBatches = isMultiBatchEdit
      ? batches
      : [{
          id: initialBatches[0]?.id ?? crypto.randomUUID(),
          quantity,
          costPrice,
          expiryDate,
          addedAt: initialBatches[0]?.addedAt ?? null,
        }]

    const validationError = validateProductFields({
      name,
      sku,
      category,
      sellingPrice,
      reorderLevel,
      batches: effectiveBatches,
      isEditing,
      initialProduct,
      existingProducts,
    })
    if (validationError) {
      setErrorMessage(validationError)
      return
    }

    setIsSubmitting(true)
    setErrorMessage('')

    try {
      const formattedBatches = effectiveBatches.map((batch) => ({
        id: batch.id,
        quantity: Number(batch.quantity),
        costPrice: Number(batch.costPrice),
        expiryDate: batch.expiryDate,
        addedAt: batch.addedAt ?? null,
      }))

      await onSubmit({
        name: name.trim(),
        sku: sku.trim(),
        category,
        quantity: Number(formattedBatches[0].quantity),
        costPrice: Number(formattedBatches[0].costPrice),
        sellingPrice: Number(sellingPrice),
        reorderLevel: Number(reorderLevel),
        expiryDate: formattedBatches[0].expiryDate,
        batches: formattedBatches,
      })
      if (!isEditing) {
        setName('')
        setSku('')
        setCategory('')
        setQuantity('1')
        setCostPrice('')
        setSellingPrice('')
        setReorderLevel('0')
        setExpiryDate('')
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to save product.')
    } finally {
      setIsSubmitting(false)
    }
  }

  let submitLabel = isSubmitting ? 'Saving...' : 'Save product'
  if (isEditing) {
    submitLabel = isSubmitting ? 'Updating...' : 'Update product'
  } else if (isBatchMode) {
    submitLabel = isSubmitting ? 'Adding batch...' : 'Add batch'
  }

  const formTitle = isEditing
    ? 'Edit product'
    : (isBatchMode ? 'Add batch to existing product' : 'Add new product')

  return (
    <form
      className="product-form"
      aria-label={formTitle}
      onSubmit={handleSubmit}
    >
      <div className="product-form-header">
        <h2 className="product-form-title">{formTitle}</h2>
        {!isEditing && (
          <div className="form-mode-tabs" role="tablist" aria-label="Add mode">
            <button
              type="button"
              role="tab"
              aria-selected={entryMode === 'new'}
              className={`form-mode-tab ${entryMode === 'new' ? 'is-active' : ''}`}
              onClick={() => handleModeChange('new')}
            >
              New product
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={entryMode === 'batch'}
              className={`form-mode-tab ${entryMode === 'batch' ? 'is-active' : ''}`}
              onClick={() => handleModeChange('batch')}
            >
              Existing product batch
            </button>
          </div>
        )}
      </div>

      {errorMessage && <p className="inventory-feedback error" role="alert">{errorMessage}</p>}

      {isBatchMode ? (
        existingProducts.length === 0 ? (
          <p className="inventory-empty">
            No existing products yet. Switch to New product to add your first item.
          </p>
        ) : (
          <div className="product-form-fields">
            <label>
              Existing product
              <select
                value={selectedProductId}
                onChange={(event) => setSelectedProductId(event.target.value)}
                required
              >
                <option value="" disabled>Select product</option>
                {existingProducts.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}{product.sku ? ` (${product.sku})` : ''} — Stock: {product.quantity}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Quantity
              <input
                type="number"
                min="1"
                step="1"
                value={batchQuantity}
                onChange={(event) => setBatchQuantity(event.target.value)}
                required
              />
            </label>
            <label>
              Cost price (₹)
              <input
                type="number"
                min="0"
                step="0.01"
                value={batchCostPrice}
                onChange={(event) => setBatchCostPrice(event.target.value)}
                placeholder="0.00"
                required
              />
            </label>
            <label>
              Expiry date
              <input
                type="date"
                min={today}
                value={batchExpiryDate}
                onChange={(event) => setBatchExpiryDate(event.target.value)}
                required
              />
            </label>
          </div>
        )
      ) : (
        <>
          <div className="product-form-fields">
            <label>
              Product name
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Whole milk"
                required
              />
            </label>
            <label>
              SKU
              <input
                type="text"
                value={sku}
                onChange={(event) => setSku(event.target.value)}
                placeholder="e.g. DAIRY-001"
                required
              />
            </label>
            <label>
              Category
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                required
              >
                <option value="" disabled>Select category</option>
                {categoryOptions.map((option) => (
                  <option key={option} value={option}>{option}</option>
                ))}
              </select>
            </label>
            {!isMultiBatchEdit && (
              <label>
                Quantity
                <input
                  type="number"
                  min={isEditing ? '0' : '1'}
                  step="1"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  required
                />
              </label>
            )}
            <label>
              Reorder level
              <input
                type="number"
                min="0"
                step="1"
                value={reorderLevel}
                onChange={(event) => setReorderLevel(event.target.value)}
                required
              />
            </label>
            {!isMultiBatchEdit && (
              <label>
                Cost price (₹)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={costPrice}
                  onChange={(event) => setCostPrice(event.target.value)}
                  placeholder="0.00"
                  required
                />
              </label>
            )}
            <label>
              Selling price (₹)
              <input
                type="number"
                min="0"
                step="0.01"
                value={sellingPrice}
                onChange={(event) => setSellingPrice(event.target.value)}
                placeholder="0.00"
                required
              />
            </label>
            {!isMultiBatchEdit && (
              <label>
                Expiry date
                <input
                  type="date"
                  min={minSingleExpiryDate}
                  value={expiryDate}
                  onChange={(event) => setExpiryDate(event.target.value)}
                  required={!isEditing || Number(quantity) > 0}
                />
              </label>
            )}
          </div>

          {isMultiBatchEdit && (
            <div className="edit-batches-section">
              <h3>Batches</h3>
              <div className="edit-batches-list">
                {batches.map((batch, index) => {
                  const originalExpiry = initialBatches[index]?.expiryDate
                  const minBatchExpiry = originalExpiry && originalExpiry < today ? undefined : today
                  return (
                    <div key={batch.id} className="edit-batch-row">
                      <span className="edit-batch-label">Batch {index + 1}</span>
                      <label>
                        Quantity
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={batch.quantity}
                          onChange={(event) => handleBatchFieldChange(batch.id, 'quantity', event.target.value)}
                          required
                        />
                      </label>
                      <label>
                        Cost price (₹)
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={batch.costPrice}
                          onChange={(event) => handleBatchFieldChange(batch.id, 'costPrice', event.target.value)}
                          required
                        />
                      </label>
                      <label>
                        Expiry date
                        <input
                          type="date"
                          min={minBatchExpiry}
                          value={batch.expiryDate}
                          onChange={(event) => handleBatchFieldChange(batch.id, 'expiryDate', event.target.value)}
                          required
                        />
                      </label>
                      <button
                        type="button"
                        className="inventory-danger-button inventory-row-button"
                        onClick={() => handleRemoveBatch(batch.id)}
                        disabled={batches.length <= 1 || isSubmitting}
                      >
                        Remove
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}

      <div className="product-form-actions">
        {(!isBatchMode || existingProducts.length > 0) && (
          <button type="submit" className="inventory-primary-button" disabled={isSubmitting}>
            {submitLabel}
          </button>
        )}
        {onCancel && (
          <button
            type="button"
            className="inventory-secondary-button"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
