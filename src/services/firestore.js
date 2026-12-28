import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import {
  deductBatchesFEFO,
  normalizeProductBatches,
  summarizeBatches,
} from '../utils/batches'
import { app } from './firebase'

export const db = getFirestore(app)

const productsCollection = collection(db, 'products')
const salesCollection = collection(db, 'sales')

async function assertUniqueSku(userId, sku, excludeProductId = null) {
  const normalizedSku = sku.trim().toLowerCase()
  const userProductsQuery = query(productsCollection, where('userId', '==', userId))
  const snapshot = await getDocs(userProductsQuery)

  const duplicate = snapshot.docs.find((document) => {
    if (excludeProductId && document.id === excludeProductId) return false
    const existingSku = document.data().sku
    return typeof existingSku === 'string' && existingSku.trim().toLowerCase() === normalizedSku
  })

  if (duplicate) {
    throw new Error(`SKU "${sku.trim()}" already exists. Enter a unique SKU.`)
  }
}

export async function saveProduct(
  { name, sku, category, quantity, costPrice, sellingPrice, reorderLevel, expiryDate },
  user,
) {
  await assertUniqueSku(user.uid, sku)

  const batchSummary = summarizeBatches([{
    id: crypto.randomUUID(),
    quantity,
    costPrice,
    expiryDate,
    addedAt: new Date().toISOString(),
  }])

  const document = await addDoc(productsCollection, {
    name,
    sku,
    category,
    sellingPrice,
    reorderLevel,
    ...batchSummary,
    userId: user.uid,
    createdAt: serverTimestamp(),
  })

  return document.id
}

export async function addProductBatch(productId, { quantity, costPrice, expiryDate }) {
  const productRef = doc(db, 'products', productId)

  await runTransaction(db, async (transaction) => {
    const productSnap = await transaction.get(productRef)
    if (!productSnap.exists()) {
      throw new Error('Selected product no longer exists.')
    }

    const existingBatches = normalizeProductBatches(productSnap.data())
    const nextBatches = [
      ...existingBatches,
      {
        id: crypto.randomUUID(),
        quantity,
        costPrice,
        expiryDate,
        addedAt: new Date().toISOString(),
      },
    ]

    transaction.update(productRef, {
      ...summarizeBatches(nextBatches),
      updatedAt: serverTimestamp(),
    })
  })
}

export async function updateProduct(
  productId,
  { name, sku, category, quantity, costPrice, sellingPrice, reorderLevel, expiryDate, batches },
  user,
) {
  if (user?.uid) {
    await assertUniqueSku(user.uid, sku, productId)
  }

  const batchSummary = summarizeBatches(
    Array.isArray(batches) && batches.length > 0
      ? batches
      : [{ quantity, costPrice, expiryDate }],
  )

  const productRef = doc(db, 'products', productId)
  await updateDoc(productRef, {
    name,
    sku,
    category,
    sellingPrice,
    reorderLevel,
    ...batchSummary,
    updatedAt: serverTimestamp(),
  })
}

export async function deleteProduct(productId) {
  const productRef = doc(db, 'products', productId)
  await deleteDoc(productRef)
}

export function listenToProducts(user, onProducts, onError) {
  const userProductsQuery = query(productsCollection, where('userId', '==', user.uid))

  return onSnapshot(
    userProductsQuery,
    (snapshot) => {
      onProducts(snapshot.docs.map((document) => ({
        id: document.id,
        ...document.data(),
      })))
    },
    onError,
  )
}

function getTimestampMs(value) {
  if (!value) return 0
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (value instanceof Date) return value.getTime()
  const parsed = new Date(value).getTime()
  return Number.isNaN(parsed) ? 0 : parsed
}

export async function recordSale({ productId, quantity }, user) {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error('Quantity must be a whole number of at least 1.')
  }

  const productRef = doc(db, 'products', productId)
  const saleRef = doc(salesCollection)

  await runTransaction(db, async (transaction) => {
    const productSnap = await transaction.get(productRef)
    if (!productSnap.exists()) {
      throw new Error('Selected product no longer exists.')
    }

    const productData = productSnap.data()
    if (productData.userId !== user.uid) {
      throw new Error('You do not have permission to sell this product.')
    }

    const existingBatches = normalizeProductBatches(productData)
    const { updatedBatches, batchesUsed } = deductBatchesFEFO(existingBatches, quantity)

    const sellingPrice = Number(productData.sellingPrice) || 0
    const total = Number((quantity * sellingPrice).toFixed(2))
    const soldAtIso = new Date().toISOString()

    transaction.update(productRef, {
      ...summarizeBatches(updatedBatches),
      lastSaleDate: soldAtIso,
      updatedAt: serverTimestamp(),
    })

    transaction.set(saleRef, {
      userId: user.uid,
      productId,
      sku: productData.sku || '',
      name: productData.name || '',
      quantity,
      sellingPrice,
      total,
      batchesUsed,
      soldAt: soldAtIso,
      createdAt: serverTimestamp(),
    })
  })

  return saleRef.id
}

export function listenToSales(user, onSales, onError) {
  const userSalesQuery = query(salesCollection, where('userId', '==', user.uid))

  return onSnapshot(
    userSalesQuery,
    (snapshot) => {
      const sales = snapshot.docs
        .map((document) => ({
          id: document.id,
          ...document.data(),
        }))
        .sort((first, second) => {
          const secondTime = getTimestampMs(second.createdAt) || getTimestampMs(second.soldAt)
          const firstTime = getTimestampMs(first.createdAt) || getTimestampMs(first.soldAt)
          return secondTime - firstTime
        })
      onSales(sales)
    },
    onError,
  )
}
