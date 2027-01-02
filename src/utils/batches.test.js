import { describe, expect, it } from 'vitest'
import {
  deductBatchesFEFO,
  getAvailableNonExpiredStock,
} from './batches'
import { getStockForecast } from './stockForecast'

describe('batch stock', () => {
  it('deducts stock from the earliest-expiring eligible batches first', () => {
    const batches = [
      { id: 'later', quantity: 5, costPrice: 3, expiryDate: '2027-06-01' },
      { id: 'no-expiry', quantity: 5, costPrice: 4, expiryDate: '' },
      { id: 'earlier', quantity: 4, costPrice: 2, expiryDate: '2027-02-01' },
    ]

    const result = deductBatchesFEFO(batches, 6, '2027-01-01')

    expect(result.batchesUsed).toEqual([
      { batchId: 'earlier', quantity: 4, costPrice: 2, expiryDate: '2027-02-01' },
      { batchId: 'later', quantity: 2, costPrice: 3, expiryDate: '2027-06-01' },
    ])
    expect(result.updatedBatches).toEqual([
      { ...batches[0], quantity: 3 },
      batches[1],
    ])
  })

  it('excludes expired batches from available stock and sales', () => {
    const batches = [
      { id: 'expired', quantity: 8, costPrice: 2, expiryDate: '2027-01-01' },
      { id: 'valid', quantity: 3, costPrice: 3, expiryDate: '2027-01-03' },
    ]
    const product = { batches }

    expect(getAvailableNonExpiredStock(product, '2027-01-02')).toBe(3)
    expect(deductBatchesFEFO(batches, 2, '2027-01-02').batchesUsed).toEqual([
      { batchId: 'valid', quantity: 2, costPrice: 3, expiryDate: '2027-01-03' },
    ])
  })

  it('rejects a sale larger than non-expired available stock', () => {
    const batches = [
      { id: 'expired', quantity: 20, costPrice: 2, expiryDate: '2027-01-01' },
      { id: 'valid', quantity: 2, costPrice: 3, expiryDate: '2027-01-03' },
    ]

    expect(() => deductBatchesFEFO(batches, 3, '2027-01-02'))
      .toThrow('Not enough non-expired stock available for this sale.')
  })
})

describe('stock forecast', () => {
  it('returns no depletion estimate when there have been no sales', () => {
    const product = {
      batches: [{ id: 'available', quantity: 12, costPrice: 3, expiryDate: '2027-01-03' }],
    }

    expect(getStockForecast(product, 0, new Date(2027, 0, 2))).toEqual({
      stock: 12,
      averageDailySales: 0,
      daysLeft: null,
    })
  })

  it('reports zero days when there is no non-expired stock', () => {
    const product = {
      batches: [{ id: 'expired', quantity: 12, costPrice: 3, expiryDate: '2027-01-01' }],
    }

    expect(getStockForecast(product, 30, new Date(2027, 0, 2))).toEqual({
      stock: 0,
      averageDailySales: 1,
      daysLeft: 0,
    })
  })
})
