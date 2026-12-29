// Combines the checked filings into one story, grouped by financial year.
import { runChecks, yearRuns } from './checks.js'
import { yearLabel, yearOfDate } from './normalise.js'
import { count, list, money, moneyFromRupees } from './format.js'

export function buildStory({ company, note, filings: all }) {
  const { filings, accounts, issues } = runChecks(all)
  const byYear = new Map(accounts.map((a) => [a.year, a]))
  accounts.forEach((now) => {
    now.compare = compare(now, byYear.get(now.year - 1), accounts)
  })
  const main = issues.filter((i) => i.size === 'main')

  return {
    company,
    note,
    filings,
    accounts,
    duplicatesRemoved: all.length - filings.length,
    dataUpTo: filings.at(-1).filed,
    chart: chartYears(accounts),
    timeline: timeline(filings, accounts, issues),
    mainIssues: main,
    smallIssues: issues.filter((i) => i.size === 'small'),
    summary: summary(accounts),
    warning: warning(main, accounts),
  }
}

// Growth against the year before, or a reason for not giving one.
function compare(now, before, accounts) {
  if (now === accounts[0]) return { text: now.partYear ? 'First year, and only part of one.' : 'First year with accounts in this data.' }
  if (now.flagged || before?.flagged) return { text: 'No growth rate, because one of the figures looks unusual.' }
  if (!before) {
    const last = accounts[accounts.indexOf(now) - 1]
    const gap = now.year - last.year
    if (last.flagged || last.partYear || !(last.revenue > 0) || !(now.revenue > 0)) return { text: 'No accounts for the year before to compare with.' }
    const times = Math.round((now.revenue / last.revenue) * 10) / 10
    return { text: `No accounts for the year before. Revenue is about ${times} times the ${yearLabel(last.year)} figure, ${gap} years earlier.` }
  }
  if (before.partYear) return { text: 'No growth rate, because the year before was a part-year.' }
  if (!(before.revenue > 0)) return { text: 'No growth rate, because the year before had no revenue.' }
  const growth = Math.round((now.revenue / before.revenue - 1) * 1000) / 10
  const words = growth === 0 ? 'Revenue was flat' : `Revenue ${growth > 0 ? 'rose' : 'fell'} ${Math.abs(growth).toLocaleString('en-IN')}%`
  return { growth, text: `${words} on the year before${now.corrected || before.corrected ? ', using a corrected figure' : ''}.` }
}

function chartYears(accounts) {
  if (!accounts.length) return []
  const byYear = new Map(accounts.map((a) => [a.year, a]))
  const years = []
  for (let year = accounts[0].year; year <= accounts.at(-1).year; year++) {
    years.push({ year, label: yearLabel(year), accounts: byYear.get(year) ?? null })
  }
  return years
}

function timeline(filings, accounts, issues) {
  const cards = new Map()
  const card = (year) => {
    if (!cards.has(year)) cards.set(year, { year, last: year, label: yearLabel(year), accounts: null, missing: false, events: [] })
    return cards.get(year)
  }
  for (const a of accounts) card(a.year).accounts = a
  const missing = issues.find((i) => i.kind === 'missing-accounts')?.years ?? []
  for (const year of missing) card(year).missing = true
  const conflicts = new Map(issues.filter((i) => i.kind === 'loan-dates').flatMap((i) => i.ids.map((id) => [id, i.key])))
  for (const f of filings) {
    if (f.kind === 'accounts') continue
    // Annual returns describe a year. Everything else goes in the year it was filed.
    const year = f.kind === 'annual return' ? f.year : yearOfDate(f.filed)
    card(year).events.push({ id: f.id, position: f.position, filed: f.filed, text: describe(f), issue: conflicts.get(f.id) ?? null })
  }

  // Join runs of empty missing years, so a 20-year gap is one card and not 20.
  const result = []
  for (const now of [...cards.values()].sort((a, b) => a.year - b.year)) {
    const before = result.at(-1)
    const empty = (c) => c.missing && !c.events.length
    if (before && empty(before) && empty(now) && now.year === before.last + 1) {
      before.last = now.year
      before.label = `${yearLabel(before.year)} to ${yearLabel(now.year)}`
    } else result.push(now)
  }
  return result.map((c) => ({ ...c, title: title(c) }))
}

function title({ accounts: a, missing, events }) {
  if (!a) {
    if (missing) return 'Accounts are not in this data'
    return events.length ? 'Other filings only' : ''
  }
  if (a.flagged) return a.revenue < 0 ? 'Revenue is negative' : 'Revenue looks unusual'
  const result = a.profit < 0 ? `a loss of ${money(-a.profit)}` : a.profit > 0 ? `a profit of ${money(a.profit)}` : 'no profit or loss'
  if (a.partYear) return `First part-year, with ${result}`
  if (a.compare.growth !== undefined) {
    const { growth } = a.compare
    const move = growth === 0 ? 'Flat revenue' : `Revenue ${growth > 0 ? 'up' : 'down'} ${Math.abs(growth).toLocaleString('en-IN', { maximumFractionDigits: 0 })}%`
    return `${move}, ${result}`
  }
  return `Revenue of ${money(a.revenue)}, ${result}`
}

function describe({ kind, form, raw }) {
  const has = (v) => typeof v === 'number'
  switch (kind) {
    case 'incorporation': {
      const capital = has(raw.capital_inr) ? ` with ${moneyFromRupees(raw.capital_inr)} capital` : ''
      const people = raw.directors?.length ? `. First directors: ${list(raw.directors, 10)}` : ''
      return `Company incorporated${capital}${people}.`
    }
    case 'annual return': return `Annual return: ${count(raw.shareholders, 'shareholder')}.`
    case 'share allotment': return `Issued ${count(raw.shares, 'share')} and raised ${moneyFromRupees(raw.raised_inr)}.`
    case 'loan registered': return `Registered a ${moneyFromRupees(raw.amount_inr)} loan from ${raw.lender}.`
    case 'loan repaid': return `Reported a ${moneyFromRupees(raw.amount_inr)} loan from ${raw.lender} as repaid.`
    case 'director joined': return `${raw.name} joined as a director.`
    case 'director left': return `${raw.name} left as a director.`
    default: return `${form}.`
  }
}

// The main sentences use only years we trust. Unusual years get a sentence of their own.
function summary(accounts) {
  if (!accounts.length) return ['This data has no accounts, so there is no revenue or profit to show.']
  const reliable = accounts.filter((a) => !a.flagged)
  const unusual = accounts.filter((a) => a.flagged)
  const named = list(unusual.map((a) => `${yearLabel(a.year)} (${money(a.revenue)} as filed)`), 3)
  if (!reliable.length) {
    return unusual.length === 1
      ? [`We cannot describe a trend. The only accounts on file show revenue of ${money(unusual[0].revenue)} in ${yearLabel(unusual[0].year)}, which looks unusual.`]
      : ['We cannot describe a reliable trend.', `Revenue looks unusual in every year on file: ${named}.`]
  }

  const lines = []
  const first = reliable[0]
  const last = reliable.at(-1)
  const firstName = first.partYear ? `its first part-year (${yearLabel(first.year)})` : yearLabel(first.year)
  if (first === last) lines.push(`Revenue was ${money(first.revenue)} in ${firstName}.`)
  else if (last.revenue === first.revenue) lines.push(`Revenue was ${money(first.revenue)} in both ${firstName} and ${yearLabel(last.year)}.`)
  else lines.push(`Revenue ${last.revenue > first.revenue ? 'grew' : 'fell'} from ${money(first.revenue)} in ${firstName} to ${money(last.revenue)} in ${yearLabel(last.year)}.`)

  const onFile = unusual.length ? 'we could rely on' : 'on file'
  const losses = reliable.filter((a) => a.profit < 0)
  if (losses.length) {
    const worst = losses.reduce((a, b) => (b.profit < a.profit ? b : a))
    const amount = `${money(-worst.profit)} in ${yearLabel(worst.year)}`
    if (unusual.length) lines.push(`The biggest loss in the years we could rely on was ${amount}.`)
    else lines.push(`${losses.length === 1 ? 'Its only loss on file' : 'Its biggest loss'} was ${amount}.`)
  }

  let streak = 0
  while (streak < reliable.length && reliable.at(-1 - streak).profit > 0) streak++
  if (streak === reliable.length && streak > 1) lines.push(`It made a profit in every year ${onFile}.`)
  else if (streak > 1) lines.push(`It has made a profit in every year ${onFile} since ${yearLabel(reliable.at(-streak).year)}.`)
  else if (last.profit < 0 && losses.length > 1) lines.push(`${yearLabel(last.year)} was also a loss, of ${money(-last.profit)}.`)
  else if (last.profit > 0) lines.push(`Profit in ${yearLabel(last.year)} was ${money(last.profit)}.`)

  if (unusual.length) lines.push(`This leaves out ${named}, because the revenue looks unusual.`)
  return lines
}

// Short phrases for the first screen, most important first.
function warning(issues, accounts) {
  const of = (kind) => issues.filter((i) => i.kind === kind)
  const parts = []
  const fixed = of('unit-fixed')
  if (fixed.length) parts.push(fixed.length === 1 ? `we corrected the unit for ${yearLabel(fixed[0].years[0])}` : `we corrected the unit for ${fixed.length} years`)
  // Counts marked years, not issues, so it always matches the question marks on the chart.
  const unusual = accounts.filter((a) => a.flagged)
  const negative = unusual.filter((a) => a.revenue < 0).map((a) => yearLabel(a.year))
  if (unusual.length > 2) {
    parts.push(`${count(unusual.length, 'year')} look unusual${negative.length ? `, including negative revenue in ${list(negative, 3)}` : ''}`)
  } else {
    unusual.forEach((a) => parts.push(`${yearLabel(a.year)} revenue ${a.revenue < 0 ? 'is negative' : 'looks unusual'}`))
  }
  const missing = of('missing-accounts')[0]
  if (missing) parts.push(missing.years.length <= 2 ? `${list(yearRuns(missing.years))} accounts are missing` : `accounts are missing for ${missing.years.length} years`)
  if (of('loan-dates').length) parts.push('the loan records conflict')
  if (of('filed-early').length) parts.push('some dates conflict')
  if (!parts.length && issues.length) parts.push(`${count(issues.length, 'problem', 'problems')} found in the filings`)
  return parts
}
