export function getDaysUntilExpiry(expiryDate, fromDate = new Date()) {
  if (!expiryDate) return null

  const expiry = expiryDate instanceof Date ? expiryDate : new Date(expiryDate)
  if (Number.isNaN(expiry.getTime())) return null

  const millisecondsPerDay = 24 * 60 * 60 * 1000
  return Math.ceil((expiry.getTime() - fromDate.getTime()) / millisecondsPerDay)
}

export function isExpiringSoon(expiryDate, thresholdDays = 30) {
  const days = getDaysUntilExpiry(expiryDate)
  return days !== null && days >= 0 && days <= thresholdDays
}
