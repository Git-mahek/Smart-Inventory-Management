import { readFileSync } from 'node:fs'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  it,
} from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore'

const projectId = 'smart-inventory-rules-tests'
const productPath = 'products/owner-product'
const salePath = 'sales/owner-sale'
let testEnvironment

function productData(userId) {
  return {
    name: 'Coffee',
    sku: 'COF-01',
    category: 'Food',
    quantity: 5,
    reorderLevel: 1,
    costPrice: 2.5,
    sellingPrice: 4,
    expiryDate: '2027-12-31',
    batches: [{
      id: 'batch-1',
      quantity: 5,
      costPrice: 2.5,
      expiryDate: '2027-12-31',
      addedAt: '2027-01-01T00:00:00.000Z',
    }],
    userId,
    createdAt: serverTimestamp(),
  }
}

function saleData(userId) {
  return {
    userId,
    productId: 'owner-product',
    sku: 'COF-01',
    name: 'Coffee',
    quantity: 1,
    sellingPrice: 4,
    total: 4,
    batchesUsed: [{
      batchId: 'batch-1',
      quantity: 1,
      costPrice: 2.5,
      expiryDate: '2027-12-31',
    }],
    soldAt: '2027-01-02T00:00:00.000Z',
    createdAt: serverTimestamp(),
  }
}

beforeAll(async () => {
  testEnvironment = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'),
    },
  })
})

afterEach(async () => {
  await testEnvironment.clearFirestore()
})

afterAll(async () => {
  await testEnvironment.cleanup()
})

describe('Firestore email verification and ownership rules', () => {
  it('allows a verified owner to save a product and sale', async () => {
    const db = testEnvironment.authenticatedContext(
      'owner',
      { email_verified: true },
    ).firestore()

    await assertSucceeds(setDoc(doc(db, productPath), productData('owner')))
    await assertSucceeds(setDoc(doc(db, salePath), saleData('owner')))
  })

  it('rejects product and sale writes from an unverified user', async () => {
    const db = testEnvironment.authenticatedContext(
      'unverified',
      { email_verified: false },
    ).firestore()

    await assertFails(setDoc(
      doc(db, 'products/unverified-product'),
      productData('unverified'),
    ))
    await assertFails(setDoc(
      doc(db, 'sales/unverified-sale'),
      saleData('unverified'),
    ))
  })

  it('rejects another account from reading or changing the owner product and sale', async () => {
    await testEnvironment.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await setDoc(doc(db, productPath), productData('owner'))
      await setDoc(doc(db, salePath), saleData('owner'))
    })

    const otherDb = testEnvironment.authenticatedContext(
      'other-account',
      { email_verified: true },
    ).firestore()

    await assertFails(getDoc(doc(otherDb, productPath)))
    await assertFails(updateDoc(doc(otherDb, productPath), { name: 'Changed' }))
    await assertFails(deleteDoc(doc(otherDb, productPath)))
    await assertFails(getDoc(doc(otherDb, salePath)))
  })

  it('rejects another account from creating product or sale documents for the owner', async () => {
    const otherDb = testEnvironment.authenticatedContext(
      'other-account',
      { email_verified: true },
    ).firestore()

    await assertFails(setDoc(
      doc(otherDb, 'products/forged-product'),
      productData('owner'),
    ))
    await assertFails(setDoc(
      doc(otherDb, 'sales/forged-sale'),
      saleData('owner'),
    ))
  })
})
