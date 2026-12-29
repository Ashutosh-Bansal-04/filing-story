// Finds problems in the filings using general rules. No company names or filing IDs here.
// Every issue says what we found, what we did, and how sure we are.
import { checkUnits } from './unitCheck.js'
import { yearLabel, yearOfDate } from './normalise.js'
import { count, day, exact, list, money, moneyFromRupees } from './format.js'

// Map.groupBy is too new for some phones.
function groupBy(items, keyOf) {
  const groups = new Map()
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item])
  return groups
}

const SURE = { certain: 'Certain', high: 'Very sure', medium: 'Fairly sure', low: 'Not sure' }
const sure = (level, why) => ({ level, label: SURE[level], why })
const ids = (filings) => [...new Set(filings.map((f) => f.id))]
const sameName = (a, b) => a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ')
const isRevised = (f) => /\brevis(ed|ion)\b/i.test(String(f.raw.note ?? ''))

export function runChecks(allFilings) {
  const issues = []
  const add = (issue) => issues.push({ size: 'main', ids: [], years: [], ...issue })

  const filings = removeCopies(allFilings, add)
  const accounts = pickAccounts(filings, add)
  fixUnits(accounts, add)
  flagNegativeRevenue(accounts, add)
  findMissingYears(filings, accounts, add)
  matchLoans(filings, add)
  checkAccountsDates(accounts, add)
  addSmallerNotes(allFilings, filings, accounts, add)

  const order = ['unit-fixed', 'unusual', 'negative-revenue', 'missing-accounts', 'loan-dates', 'versions', 'filed-early', 'id-clash']
  const rank = (issue) => (order.includes(issue.kind) ? order.indexOf(issue.kind) : order.length)
  issues.sort((a, b) => rank(a) - rank(b))
  return { filings, accounts, issues: issues.map((issue, i) => ({ ...issue, key: `issue-${i + 1}` })) }
}

// The same filing listed twice: same ID, same contents, only the date format may differ.
function removeCopies(all, add) {
  const kept = []
  const groups = new Map()
  for (const filing of all) {
    const same = groups.get(filing.id) ?? []
    const copy = same.find((other) => contents(other) === contents(filing))
    if (copy) {
      copy.copies = [...(copy.copies ?? []), filing]
      continue
    }
    const fresh = { ...filing }
    kept.push(fresh)
    groups.set(filing.id, [...same, fresh])
  }

  const repeated = kept.filter((f) => f.copies)
  if (repeated.length) {
    const dates = repeated.some((f) => f.copies.some((c) => c.raw.filed !== f.raw.filed))
    add({
      kind: 'duplicate',
      title: repeated.length === 1 ? 'One filing appears twice' : `${repeated.length} filings appear more than once`,
      found: `${list(ids(repeated))} ${repeated.length === 1 ? 'is' : 'are'} listed more than once with the same contents${
        dates ? '. Only the way the date is written differs' : ''
      }.`,
      did: 'We counted each filing once.',
      sure: sure('certain', 'The ID, form, date and figures all match.'),
      ids: ids(repeated),
      years: repeated.map((f) => f.year ?? yearOfDate(f.filed)),
    })
  }
  const clashing = [...groups.values()].filter((group) => group.length > 1)
  if (clashing.length) {
    add({
      kind: 'id-clash',
      title: 'Different filings share one ID',
      found: `${list(clashing.map((g) => g[0].id))} ${clashing.length === 1 ? 'is' : 'are'} used for filings with different contents.`,
      did: 'We kept every one of them, because we cannot tell which is wrong.',
      sure: sure('certain', 'The contents differ. We do not know the reason.'),
      ids: clashing.map((g) => g[0].id),
    })
  }
  return kept.sort((a, b) => a.filed.localeCompare(b.filed) || a.position - b.position)
}

function contents(filing) {
  const fields = { ...filing.raw, filed: filing.filed }
  return JSON.stringify(Object.keys(fields).sort().map((key) => [key, fields[key]]))
}

// One set of accounts per year. A version marked "Revised" wins, then the latest filed.
function pickAccounts(filings, add) {
  const byYear = groupBy(filings.filter((f) => f.kind === 'accounts'), (f) => f.year)
  return [...byYear.entries()]
    .sort(([a], [b]) => a - b)
    .map(([year, versions]) => {
      const marked = versions.filter(isRevised)
      const used = { ...(marked.length ? marked : versions).at(-1), replaced: [], corrected: false, flagged: false }
      used.replaced = versions.filter((v) => v.position !== used.position)
      if (used.replaced.length) {
        const isLatest = used.replaced.every((v) => v.filed < used.filed)
        const level = marked.length === 1 && isLatest ? 'certain' : marked.length === 1 || isLatest ? 'medium' : 'low'
        const old = used.replaced.at(-1)
        add({
          kind: 'versions',
          title: `${yearLabel(year)} accounts were filed ${versions.length === 2 ? 'twice' : `${versions.length} times`}`,
          found: `${old.id} says revenue ${money(old.revenue)} and profit ${money(old.profit)}. ${used.id} says revenue ${money(used.revenue)} and profit ${money(used.profit)}.`,
          did: `We used ${used.id}, ${marked.length ? 'which is marked as revised' : 'the latest one filed'}, and kept the ${versions.length === 2 ? 'other' : 'others'} in the full table.`,
          sure: sure(
            level,
            level === 'certain'
              ? 'It was filed later and is marked as revised.'
              : marked.length
                ? 'It is marked as revised, but the order of the filings does not fully settle it.'
                : 'Neither version says it replaces the other.',
          ),
          ids: ids(versions),
          years: [year],
        })
      }
      return used
    })
}

function fixUnits(accounts, add) {
  for (const result of checkUnits(accounts)) {
    if (result.type === 'unclear') {
      result.accounts.forEach((a) => { a.flagged = true })
      add({
        kind: 'unusual',
        title: 'The revenue figures do not fit together',
        found: `Some years are at least 20 times larger than others: ${list(result.accounts.map((a) => `${money(a.revenue)} in ${yearLabel(a.year)} (${a.id})`))}.`,
        did: 'We did not change anything. All of these years are shown as filed and marked with a question mark.',
        sure: sure('low', 'We cannot tell which figures are wrong, because no scale has more years behind it. It could be a unit mistake or a real change.'),
        ids: ids(result.accounts),
        years: result.accounts.map((a) => a.year),
      })
      continue
    }

    const { now, before, after, nearest, times, way } = result
    const label = yearLabel(now.year)
    const filed = `${exact(now.raw.revenue)} ${now.unit}`
    const size = way > 0 ? 'smaller' : 'larger'
    if (result.type === 'correct') {
      now.asFiled = { revenue: now.revenue, profit: now.profit }
      now.revenue = result.revenue
      now.profit = result.profit
      now.corrected = true
      now.unitUsed = result.unit
      add({
        kind: 'unit-fixed',
        title: `${label} looks like it was filed in the wrong unit`,
        found: `${now.id} says revenue ${filed} and profit ${exact(now.raw.profit)} ${now.unit}. That is about ${count(times, 'time', 'times')} ${size} than the years around it: ${yearLabel(before.year)} (${money(before.revenue)}) and ${yearLabel(after.year)} (${money(after.revenue)}).`,
        did: `We read both figures as ${result.unit}: revenue ${money(now.revenue)}, profit ${money(now.profit)}. The values as filed stay visible.`,
        sure: sure('high', `Reading it as ${result.unit} brings both revenue and profit in line with the years around it. Only a corrected filing could prove it.`),
        ids: [now.id],
        years: [now.year],
      })
      continue
    }
    now.flagged = true
    add({
      kind: 'unusual',
      title: `${label} revenue looks unusual`,
      found: `${now.id} says ${filed}. That is about ${count(times, 'time', 'times')} ${size} than ${yearLabel(nearest.year)} (${money(nearest.revenue)}), and most other years are on that scale.`,
      did: 'We did not change it. It is shown as filed, marked with a question mark, and left out of the summary trend.',
      sure: sure('low', `It could be a unit mistake or a real change. We did not correct it because ${result.reason}.`),
      ids: [now.id],
      years: [now.year],
    })
  }
}

// Negative profit is an ordinary loss. Negative revenue is rare enough to point out.
function flagNegativeRevenue(accounts, add) {
  for (const now of accounts.filter((a) => a.revenue < 0)) {
    now.flagged = true
    add({
      kind: 'negative-revenue',
      title: `${yearLabel(now.year)} revenue is negative`,
      found: `${now.id} says revenue ${exact(now.raw.revenue)} ${now.unit}.`,
      did: 'We did not change it. It is shown as filed, marked with a question mark, and left out of the summary trend.',
      sure: sure('certain', 'The filing says so. We do not know why: it may be a mistake, or large returns or reversals.'),
      ids: [now.id],
      years: [now.year],
    })
  }
}

function findMissingYears(filings, accounts, add) {
  const report = (kind, have, first, last, words) => {
    const missing = []
    for (let year = first; year <= last; year++) if (!have.has(year)) missing.push(year)
    if (!missing.length) return
    const many = missing.length > 1
    add({
      kind,
      title: many ? `${words.many} for ${missing.length} years are not in this data` : `${yearLabel(missing[0])} ${words.one} not in this data`,
      found: `There is no ${words.form} filing for ${list(yearRuns(missing))}.`,
      did: words.did,
      sure: sure('certain', 'It is not in this file. We do not know whether the company filed it.'),
      years: missing,
    })
  }

  const returns = filings.filter((f) => f.kind === 'annual return')
  const covered = [...accounts, ...returns].map((f) => f.year)
  if (!covered.length) return
  const start = filings.find((f) => f.kind === 'incorporation')
  let first = Math.min(...covered)
  // A company formed in January to March may fold that short period into its next year.
  if (start) first = Math.min(first, yearOfDate(start.filed) + (Number(start.filed.slice(5, 7)) <= 3 ? 1 : 0))
  const last = Math.max(...covered)

  report('missing-accounts', new Set(accounts.map((a) => a.year)), first, last, {
    one: 'accounts are', many: 'Accounts', form: 'accounts',
    did: 'We left a gap in the chart. We did not estimate anything.',
  })
  report('missing-returns', new Set(returns.map((r) => r.year)), first, last, {
    one: 'annual return is', many: 'Annual returns', form: 'annual return',
    did: 'We list it here only. It does not change the revenue or profit figures.',
  })
}

// [2018, 2019, 2020, 2023] becomes ["2018-19 to 2020-21", "2023-24"].
export function yearRuns(years) {
  const runs = []
  for (const year of years) {
    const run = runs.at(-1)
    if (run && year === run[1] + 1) run[1] = year
    else runs.push([year, year])
  }
  return runs.map(([a, b]) => (a === b ? yearLabel(a) : `${yearLabel(a)} to ${yearLabel(b)}`))
}

// A repayment is matched to a registration with the same lender and amount.
function matchLoans(filings, add) {
  const open = filings.filter((f) => f.kind === 'loan registered')
  for (const paid of filings.filter((f) => f.kind === 'loan repaid')) {
    const same = open.filter((l) => sameName(l.raw.lender, paid.raw.lender) && l.raw.amount_inr === paid.raw.amount_inr)
    const match = same.find((l) => l.filed <= paid.filed) ?? same[0]
    const what = `${moneyFromRupees(paid.raw.amount_inr)} loan from ${paid.raw.lender}`
    if (match) open.splice(open.indexOf(match), 1)
    if (match && match.filed <= paid.filed) continue
    add({
      kind: 'loan-dates',
      title: match ? 'A loan was repaid before it was registered' : 'A loan repayment has no matching loan',
      found: match
        ? `The ${what} shows as repaid on ${day(paid.filed)} (${paid.id}) but registered on ${day(match.filed)} (${match.id}).`
        : `The ${what} shows as repaid on ${day(paid.filed)} (${paid.id}), but no filing registers a loan with that lender and amount.`,
      did: 'We show the dates as filed and did not guess new ones. We cannot tell from this data whether a loan is still outstanding.',
      sure: sure(
        'certain',
        match
          ? 'The dates conflict. The cause is unknown: one date may be wrong, or these may be two different loans.'
          : 'The record is not in this file. We do not know why.',
      ),
      ids: match ? [match.id, paid.id] : [paid.id],
      years: [...new Set([paid, match].filter(Boolean).map((f) => yearOfDate(f.filed)))],
    })
  }
}

function checkAccountsDates(accounts, add) {
  const early = accounts.filter((a) => a.filed <= `${a.year + 1}-03-31`)
  if (!early.length) return
  add({
    kind: 'filed-early',
    title: 'Accounts were filed before their year ended',
    found: `${list(early.map((a) => `${a.id} (${yearLabel(a.year)}, filed ${day(a.filed)})`))}.`,
    did: 'We show the figures as filed.',
    sure: sure('certain', 'The date and the year conflict. We cannot tell which one is wrong.'),
    ids: ids(early),
    years: early.map((a) => a.year),
  })
}

function addSmallerNotes(all, filings, accounts, add) {
  const small = (issue) => add({ size: 'small', ...issue })

  const units = groupBy(accounts.flatMap((a) => [a, ...a.replaced]), (a) => a.unit)
  if (units.size > 1) {
    small({
      kind: 'mixed-units',
      title: 'Figures are filed in different units',
      found: `${[...units].map(([unit, group]) => `${unit}: ${list(ids(group))}`).join('. ')}.`,
      did: 'We converted everything to lakhs. The full table shows each value as filed.',
      sure: sure('certain', 'Each filing states its unit.'),
      ids: [...units.values()].flatMap(ids),
    })
  }

  const odd = all.filter((f) => f.dateFormat !== 'iso')
  if (odd.length) {
    const unclear = odd.filter((f) => f.dateAmbiguous)
    small({
      kind: 'date-format',
      title: 'Dates are written in different ways',
      found: `${list(odd.map((f) => `${f.id} says ${f.raw.filed}`))}. The usual form here is year-month-day.`,
      did: 'We read these as day, month, year.',
      sure: unclear.length
        ? sure('medium', `${list(ids(unclear))} could also be read as month first.`)
        : sure('certain', 'Read any other way, these would not be real dates.'),
      ids: ids(odd),
    })
  }

  const late = outOfOrder(filings)
  if (late.length) {
    small({
      kind: 'id-order',
      title: 'Filing IDs do not follow the dates',
      found: `${list(ids(late))} ${late.length === 1 ? 'has' : 'have'} an earlier date than a filing with a lower ID.`,
      did: 'We ordered the story by date, not by ID.',
      sure: sure('certain', 'The dates and IDs are clear. It may be harmless, or a date may be wrong.'),
      ids: ids(late),
    })
  }

  const start = filings.find((f) => f.kind === 'incorporation')
  const first = accounts[0]
  if (start && first && yearOfDate(start.filed) === first.year && start.filed > `${first.year}-04-30`) {
    first.partYear = true
    small({
      kind: 'part-year',
      title: `${yearLabel(first.year)} was not a full year`,
      found: `The company was incorporated on ${day(start.filed)} (${start.id}), so its first accounts cover only part of the year.`,
      did: 'We marked it as a part-year and did not work out a growth rate from it.',
      sure: sure('high', 'This assumes the year ended on 31 March, as usual in India.'),
      ids: [start.id, first.id],
      years: [first.year],
    })
  }

  const returns = filings.filter((f) => f.kind === 'annual return').sort((a, b) => a.year - b.year)
  const changes = returns.slice(1).map((now, i) => [returns[i], now]).filter(([a, b]) => a.raw.shareholders !== b.raw.shareholders)
  if (changes.length) {
    small({
      kind: 'shareholders',
      title: 'Shareholder numbers change without details',
      found: `${list(changes.map(([a, b]) => `${a.raw.shareholders} in ${yearLabel(a.year)} (${a.id}) to ${b.raw.shareholders} in ${yearLabel(b.year)} (${b.id})`), 3)}.`,
      did: 'We show the numbers, but do not say who joined or left, or when.',
      sure: sure('certain', 'These filings do not name the shareholders.'),
      ids: [...new Set(changes.flat().map((f) => f.id))],
    })
  }

  const latest = filings.at(-1)
  small({
    kind: 'data-ends',
    title: `This data ends on ${day(latest.filed)}`,
    found: `The latest filing in the file is ${latest.id}.`,
    did: 'We say "data up to" at the top of the page. Later filings may exist.',
    sure: sure('certain', 'This is the last date in the file.'),
    ids: [latest.id],
  })
}

// Filings dated earlier than something with a lower number, e.g. S1190 dated before S1171.
function outOfOrder(filings) {
  const numbered = filings
    .map((f) => ({ f, prefix: f.id.replace(/\d+$/, ''), number: Number(f.id.match(/\d+$/)?.[0] ?? NaN) }))
    .filter((x) => !Number.isNaN(x.number))
  if (new Set(numbered.map((x) => x.prefix)).size > 1) return []
  numbered.sort((a, b) => a.number - b.number)
  let latest = ''
  return numbered.filter(({ f }) => {
    const early = f.filed < latest
    if (f.filed > latest) latest = f.filed
    return early
  }).map((x) => x.f)
}
