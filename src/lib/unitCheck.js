// Finds years whose revenue is on a different scale from the other years.
//
// Step 1, which years do not fit: years within 20 times of each other form a group.
// We trust the group with the most years and doubt the rest. If two groups are
// equally large (always so with just two years) we cannot tell, so we doubt them all.
//
// Step 2, what to do about a doubted year. We CORRECT its unit only when:
//   1. Its nearest years on BOTH sides are trusted and at most 2 years away.
//   2. Those two years broadly agree with each other (within 10 times).
//   3. Revenue and profit are both at least 20 times out, in the same direction.
//   4. One other unit brings BOTH revenue and profit back in line
//      (revenue within 3 times, profit within 4 times, of the years around it).
//   5. No year one step further out is close to the value as filed.
// Otherwise we only FLAG it and leave the number exactly as filed.
// Zero and negative revenue have no scale, so they are not compared here.
import { UNITS, toLakhs } from './normalise.js'

const FAR_OUT = 20
const NEIGHBOURS_AGREE = 10
const REVENUE_FITS = 3
const PROFIT_FITS = 4
const MAX_YEARS_AWAY = 2

const middle = (a, b) => Math.sqrt(a * b)
const within = (value, target, times) => value > 0 && target > 0 && value <= target * times && value >= target / times

// +1 when value is far too small, -1 when far too large, 0 when neither.
function direction(value, other) {
  if (!(value > 0) || !(other > 0)) return 0
  if (other / value >= FAR_OUT) return 1
  if (value / other >= FAR_OUT) return -1
  return 0
}

// Puts years on a similar scale together, comparing each with the latest year in a group.
function groupByScale(accounts) {
  const groups = []
  for (const now of accounts) {
    if (!(now.revenue > 0)) continue
    const distance = (group) => Math.abs(Math.log(now.revenue / group.at(-1).revenue))
    const [closest] = groups
      .filter((group) => direction(now.revenue, group.at(-1).revenue) === 0)
      .sort((a, b) => distance(a) - distance(b))
    if (closest) closest.push(now)
    else groups.push([now])
  }
  return groups.sort((a, b) => b.length - a.length)
}

// accounts: one entry per year, sorted by year, with revenue and profit in lakhs.
export function checkUnits(accounts) {
  const [largest, second] = groupByScale(accounts)
  if (!second) return []
  if (second.length === largest.length) {
    return [{ type: 'unclear', accounts: accounts.filter((a) => a.revenue > 0) }]
  }
  const trusted = new Set(largest)
  return accounts.filter((a) => a.revenue > 0 && !trusted.has(a)).map((now) => checkYear(now, accounts, trusted))
}

function checkYear(now, accounts, trusted) {
  const nearest = [...trusted].sort((a, b) => Math.abs(a.year - now.year) - Math.abs(b.year - now.year))[0]
  const i = accounts.indexOf(now)
  const before = accounts[i - 1]
  const after = accounts[i + 1]
  const ratio = nearest.revenue / now.revenue
  const flag = (reason) => ({ type: 'flag', now, nearest, way: ratio > 1 ? 1 : -1, times: Math.round(Math.max(ratio, 1 / ratio)), reason })

  if (!trusted.has(before) || !trusted.has(after)) return flag('there is no reliable year on both sides to check it against')
  const target = middle(before.revenue, after.revenue)
  const way = direction(now.revenue, before.revenue)
  if (way === 0 || way !== direction(now.revenue, after.revenue)) return flag('it is not clearly out of line with the years on both sides')
  if (now.year - before.year > MAX_YEARS_AWAY || after.year - now.year > MAX_YEARS_AWAY) {
    return flag('the nearest years with accounts are too far away to compare')
  }
  if (!within(before.revenue, after.revenue, NEIGHBOURS_AGREE)) return flag('the years around it do not agree with each other')
  const furtherOut = [accounts[i - 2], accounts[i + 2]].filter(Boolean)
  if (furtherOut.some((other) => within(now.revenue, other.revenue, REVENUE_FITS))) {
    return flag('another nearby year is on the same scale')
  }
  const unit = Object.keys(UNITS).find(
    (name) => name !== now.unit && within(toLakhs(now.raw.revenue, name), target, REVENUE_FITS),
  )
  if (!unit) return flag('no other unit brings revenue back in line')

  const profitTarget = middle(Math.abs(before.profit), Math.abs(after.profit))
  const profitWasOut = direction(Math.abs(now.profit), profitTarget) === way
  const profitNowFits = within(Math.abs(toLakhs(now.raw.profit, unit)), profitTarget, PROFIT_FITS)
  if (!profitWasOut || !profitNowFits) return flag('changing the unit fixes revenue but not profit')

  return {
    type: 'correct',
    now,
    before,
    after,
    way,
    times: Math.round(way > 0 ? target / now.revenue : now.revenue / target),
    unit,
    revenue: toLakhs(now.raw.revenue, unit),
    profit: toLakhs(now.raw.profit, unit),
  }
}
