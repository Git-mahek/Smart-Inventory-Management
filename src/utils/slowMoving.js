export function isSlowMoving(product, thresholdDays = 30, now = new Date()) {
  if (!product?.lastSaleDate) return false

  const lastSale = product.lastSaleDate instanceof Date
    ? product.lastSaleDate
    : new Date(product.lastSaleDate)

  if (Number.isNaN(lastSale.getTime())) return false

  const daysSinceSale =
    (now.getTime() - lastSale.getTime()) / (24 * 60 * 60 * 1000)

  return daysSinceSale >= thresholdDays
}
