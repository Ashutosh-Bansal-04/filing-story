const indian = (value, decimals) =>
  value.toLocaleString('en-IN', { maximumFractionDigits: decimals })

const minus = (value) => (value < 0 ? '-' : '')

// Lakhs in, everyday words out: ₹22.6 lakh, ₹11.25 crore.
export function money(lakhs) {
  const size = Math.abs(lakhs)
  if (size >= 100) return `${minus(lakhs)}₹${indian(size / 100, 2)} crore`
  if (size >= 1) return `${minus(lakhs)}₹${indian(size, 2)} lakh`
  return `${minus(lakhs)}₹${indian(size * 100000, 0)}`
}

export const moneyFromRupees = (rupees) => money(rupees / 100000)

export const exact = (value) => indian(value, 7)

export const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`

// Stops a year such as 2021-22 from splitting across two lines.
export const keepYears = (text) => text.replace(/(\d{4})-(\d{2})\b/g, '$1\u2060-\u2060$2')

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function day(iso) {
  const [year, month, date] = iso.split('-').map(Number)
  return `${date} ${MONTHS[month - 1]} ${year}`
}

export function list(items, max = 6) {
  const shown = items.slice(0, max)
  const rest = items.length - shown.length
  if (rest > 0) return `${shown.join(', ')} and ${rest} more`
  if (shown.length < 2) return shown.join('')
  return `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`
}
