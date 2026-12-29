// The sample file: every number checked by hand, and every known problem.
import { readFileSync } from 'node:fs'
import { describe, expect, it, test } from 'vitest'
import { issue, storyOf } from './helpers.js'

const story = storyOf(readFileSync('src/data/filings.json', 'utf8'))
const year = (label) => story.chart.find((y) => y.label === label)

describe('hand-checked table, in lakhs', () => {
  test.each([
    ['2016-17', 'S1014', 18.4, -3.1],
    ['2017-18', 'S1042', 96.4, 4.1],
    ['2018-19', 'S1081', 214.7, 18.2],
    ['2019-20', 'S1129', 198.3, -22.6],
    ['2021-22', 'S1171', 412.9, 29.8],
    ['2022-23', 'S1204', 638, 54],
    ['2023-24', 'S1239', 891, 77],
    ['2024-25', 'S1266', 1124.6, 102.3],
  ])('%s from %s: revenue %d, profit %d', (label, id, revenue, profit) => {
    const { accounts } = year(label)
    expect([accounts.id, accounts.revenue, accounts.profit]).toEqual([id, revenue, profit])
  })
  it('has no numbers for 2020-21', () => expect(year('2020-21').accounts).toBeNull())
  it('covers exactly nine years', () => expect(story.chart).toHaveLength(9))
})

describe('each problem in the data', () => {
  test.each([
    ['unit-fixed', ['S1239'], 'high'],
    ['missing-accounts', [], 'certain'],
    ['versions', ['S1166', 'S1171'], 'certain'],
    ['loan-dates', ['S1102', 'S1190'], 'certain'],
    ['duplicate', ['S1081'], 'certain'],
    ['missing-returns', [], 'certain'],
    ['mixed-units', ['S1014', 'S1204'], 'certain'],
    ['date-format', ['S1081'], 'certain'],
    ['id-order', ['S1130', 'S1131', 'S1190'], 'certain'],
    ['part-year', ['S1001', 'S1014'], 'high'],
    ['shareholders', ['S1043', 'S1205'], 'certain'],
    ['data-ends', ['S1266'], 'certain'],
  ])('finds %s', (kind, ids, level) => {
    const found = issue(story, kind)
    expect(found, `${kind} was not found`).toBeTruthy()
    expect(found.ids).toEqual(expect.arrayContaining(ids))
    expect(found.sure.level).toBe(level)
    expect(found.did).not.toBe('')
  })
  it('finds nothing else', () => expect(story.mainIssues.length + story.smallIssues.length).toBe(12))

  it('keeps the original 2023-24 value and shows it', () => {
    const { accounts } = year('2023-24')
    expect(accounts.raw).toMatchObject({ unit: 'lakhs', revenue: 8.91, profit: 0.77 })
    expect(accounts.asFiled).toEqual({ revenue: 8.91, profit: 0.77 })
    expect(issue(story, 'unit-fixed').found).toContain('8.91 lakhs')
  })
  it('keeps the replaced 2021-22 version', () => {
    expect(year('2021-22').accounts.replaced.map((r) => [r.id, r.revenue, r.profit])).toEqual([['S1166', 402.9, 31.5]])
  })
  it('names the missing years', () => {
    expect(issue(story, 'missing-accounts').years).toEqual([2020])
    expect(issue(story, 'missing-returns').years).toEqual([2018, 2019, 2020, 2021, 2023, 2024])
  })
  it('uses the agreed loan wording', () => {
    expect(issue(story, 'loan-dates').did).toContain('cannot tell from this data whether a loan is still outstanding')
  })
  it('gives no growth rate after a part-year or a gap', () => {
    expect(year('2017-18').accounts.compare.growth).toBeUndefined()
    expect(year('2021-22').accounts.compare.growth).toBeUndefined()
    expect(year('2022-23').accounts.compare.growth).toBe(54.5)
  })
  it('counts the duplicate once', () => {
    expect(story.duplicatesRemoved).toBe(1)
    expect(story.filings).toHaveLength(18)
  })
  it('does not change the loaded file', () => {
    const raw = JSON.parse(readFileSync('src/data/filings.json', 'utf8')).filings
    for (const f of story.filings) expect(raw).toContainEqual(f.raw)
  })
})
