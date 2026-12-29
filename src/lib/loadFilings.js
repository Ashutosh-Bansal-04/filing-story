// Reads the text of a filings file and either returns clean filings
// or a friendly explanation of what is wrong and how to fix it.
import { findBrokenLine } from './jsonError.js'
import { readDate, readFinancialYear, readUnit, toLakhs } from './normalise.js'

const isText = (v) => typeof v === 'string' && v.trim() !== ''
const isNumber = (v) => typeof v === 'number' && Number.isFinite(v)
const isBlank = (v) => v === undefined || v === null || v === ''

// What each kind of filing must contain, on top of id, form and filed.
const FIELDS = {
  accounts: { financial_year: 'year', unit: 'unit', revenue: 'number', profit: 'number' },
  'annual return': { financial_year: 'year', shareholders: 'number' },
  'share allotment': { shares: 'number', raised_inr: 'number' },
  'loan registered': { lender: 'text', amount_inr: 'number' },
  'loan repaid': { lender: 'text', amount_inr: 'number' },
  'director joined': { name: 'text' },
  'director left': { name: 'text' },
}

const fail = (title, detail, fix, problems = []) => ({ ok: false, error: { title, detail, fix, problems } })

export function loadFilings(text) {
  if (!isText(text)) {
    return fail(
      'There is nothing to read yet',
      'The file or text box is empty.',
      'Choose a filings .json file, or paste its contents.',
    )
  }

  let data
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    const line = findBrokenLine(text.replace(/^\uFEFF/, ''))
    return fail(
      'This is not complete JSON',
      line ? `The text could not be read as JSON. It breaks at line ${line}.` : 'The text could not be read as JSON. It stops before the end.',
      'Look for a missing comma, quote or bracket near there. If you copied the text, check that you copied all of it.',
    )
  }

  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return fail(
      'This file has a different layout',
      'It should be one object with a "company" name and a list of "filings".',
      'See the example format below.',
    )
  }
  const missing = [!isText(data.company) && '"company"', !Array.isArray(data.filings) && '"filings"'].filter(Boolean)
  if (missing.length) {
    return fail(
      'Some required fields are missing',
      `We could not find ${missing.join(' or ')} at the top level of the file.`,
      '"company" should be the company name, and "filings" should be a list.',
    )
  }
  if (data.filings.length === 0) {
    return fail('There are no filings in this file', 'The "filings" list is empty.', 'Add at least one filing and try again.')
  }

  const problems = []
  const filings = data.filings.map((raw, index) => readFiling(raw, index, problems))
  if (problems.length) {
    const unitsOnly = problems.every((p) => p.kind === 'unit')
    const missingOnly = problems.every((p) => p.kind === 'missing')
    return fail(
      unitsOnly ? 'We do not know one of the units' : missingOnly ? 'Some required fields are missing' : 'Some filings need fixing',
      'We have not shown a story, because leaving these filings out could mislead the reader.',
      'Fix the filings listed here and load the file again.',
      problems.map((p) => p.message),
    )
  }

  return { ok: true, data: { company: data.company.trim(), note: isText(data.note) ? data.note.trim() : '', filings } }
}

function readFiling(raw, index, problems) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    problems.push({ kind: 'other', message: `Filing number ${index + 1} is not an object.` })
    return null
  }
  const name = isBlank(raw.id) ? `Filing number ${index + 1}` : `Filing ${raw.id}`
  const add = (kind, message) => problems.push({ kind, message: `${name}: ${message}` })

  const absent = ['id', 'form', 'filed'].filter((field) => isBlank(raw[field]))
  const kind = isText(raw.form) ? raw.form.trim().toLowerCase() : ''
  const extra = Object.hasOwn(FIELDS, kind) ? FIELDS[kind] : {}
  absent.push(...Object.keys(extra).filter((field) => isBlank(raw[field])))
  if (absent.length) add('missing', `missing ${absent.map((f) => `"${f}"`).join(', ')}.`)

  if (!isBlank(raw.form) && !isText(raw.form)) add('other', '"form" should be text.')
  const filed = readDate(raw.filed)
  if (!isBlank(raw.filed) && !filed) {
    add('other', `the date "${raw.filed}" is not one we can read. Use 2024-10-30 or 30/10/2024.`)
  }
  for (const [field, type] of Object.entries(extra)) {
    const value = raw[field]
    if (isBlank(value)) continue
    if (type === 'number' && !isNumber(value)) add('other', `"${field}" should be a plain number, not "${value}".`)
    if (type === 'text' && !isText(value)) add('other', `"${field}" should be text.`)
    if (type === 'year' && readFinancialYear(value) === null) {
      add('other', `"${value}" is not a financial year. Use the form 2023-24.`)
    }
    if (type === 'unit' && !readUnit(value)) {
      add('unit', `"${value}" is not a unit we know. Use rupees, thousands, lakhs, millions or crores.`)
    }
  }
  if (!isBlank(raw.directors) && !(Array.isArray(raw.directors) && raw.directors.every(isText))) {
    add('other', '"directors" should be a list of names.')
  }
  if (!isBlank(raw.capital_inr) && !isNumber(raw.capital_inr)) add('other', '"capital_inr" should be a plain number.')

  const unit = readUnit(raw.unit)
  const isAccounts = kind === 'accounts' && unit && isNumber(raw.revenue) && isNumber(raw.profit)
  return {
    raw, // untouched original
    position: index,
    id: String(raw.id),
    form: String(raw.form ?? '').trim(),
    kind,
    filed: filed?.iso,
    dateFormat: filed?.format,
    dateAmbiguous: Boolean(filed?.ambiguous),
    year: readFinancialYear(raw.financial_year),
    unit,
    revenue: isAccounts ? toLakhs(raw.revenue, unit) : null,
    profit: isAccounts ? toLakhs(raw.profit, unit) : null,
  }
}
