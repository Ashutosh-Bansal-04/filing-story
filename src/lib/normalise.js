// Turns dates, financial years and units into one common form.
// Nothing here throws data away: callers always keep the original value too.

// How many lakhs one of each unit is worth.
export const UNITS = {
  rupees: { inLakhs: 1 / 100000, names: ['rupee', 'rupees', 'rs', 'inr'] },
  thousands: { inLakhs: 1 / 100, names: ['thousand', 'thousands'] },
  lakhs: { inLakhs: 1, names: ['lakh', 'lakhs', 'lac', 'lacs'] },
  millions: { inLakhs: 10, names: ['million', 'millions'] },
  crores: { inLakhs: 100, names: ['crore', 'crores', 'cr'] },
}

export function readUnit(text) {
  if (typeof text !== 'string') return null
  const wanted = text.trim().toLowerCase().replace(/\.$/, '')
  const found = Object.entries(UNITS).find(([, unit]) => unit.names.includes(wanted))
  return found ? found[0] : null
}

export function toLakhs(value, unit) {
  // Rounding removes tiny binary errors such as 0.54 * 100 = 54.00000000000001.
  return Math.round(value * UNITS[unit].inLakhs * 1e7) / 1e7
}

// Accepts 2019-10-29 and the Indian order 29/10/2019 or 29-10-2019.
export function readDate(text) {
  if (typeof text !== 'string') return null
  const value = text.trim()
  let year, month, day, format
  let match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (match) {
    ;[, year, month, day] = match.map(Number)
    format = 'iso'
  } else {
    match = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
    if (!match) return null
    ;[, day, month, year] = match.map(Number)
    format = 'day-first'
  }
  const date = new Date(Date.UTC(year, month - 1, day))
  const isReal = date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  if (!isReal || year < 1850 || year > 2100) return null
  return {
    iso: date.toISOString().slice(0, 10),
    format,
    // 04/05/2019 could be April or May. We read it as 4 May, but we say so.
    ambiguous: format === 'day-first' && day <= 12 && month <= 12 && day !== month,
  }
}

// A financial year is stored as the year it starts: 2016-17 is 2016.
export function readFinancialYear(text) {
  const match = typeof text === 'string' && text.trim().match(/^(\d{4})\s*[-–/]\s*(\d{2}|\d{4})$/)
  if (!match) return null
  const start = Number(match[1])
  if (start < 1850 || start > 2100) return null
  const end = match[2].length === 4 ? Number(match[2]) : null
  const isNextYear = end ? end === start + 1 : Number(match[2]) === (start + 1) % 100
  return isNextYear ? start : null
}

// Indian financial years run from 1 April to 31 March.
export function yearOfDate(iso) {
  const [year, month] = iso.split('-').map(Number)
  return month >= 4 ? year : year - 1
}

export const yearLabel = (start) => `${start}-${String((start + 1) % 100).padStart(2, '0')}`
