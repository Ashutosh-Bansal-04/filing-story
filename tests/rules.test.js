// The rules must work for other companies, not just the sample.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { accounts, issue, kinds, storyOf } from './helpers.js'

const years = (...rows) => rows.map(([y, rev, profit, more], i) => accounts(`A${i + 1}`, y, rev, profit, more))
const revenue = (story) => story.accounts.map((a) => a.revenue)

describe('unit rule', () => {
  it('corrects a year that is 100 times too small when revenue and profit both fit', () => {
    const story = storyOf(years(['2020-21', 500, 40], ['2021-22', 6, 0.5], ['2022-23', 700, 55]))
    expect(revenue(story)).toEqual([500, 600, 700])
    expect(issue(story, 'unit-fixed').ids).toEqual(['A2'])
  })
  it('corrects a year that is 100 times too large', () => {
    const story = storyOf(years(['2020-21', 500, 40], ['2021-22', 600, 50, { unit: 'crores' }], ['2022-23', 700, 55]))
    expect(revenue(story)).toEqual([500, 600, 700])
  })
  it('corrects a loss year too', () => {
    const story = storyOf(years(['2020-21', 500, 40], ['2021-22', 6, -0.5], ['2022-23', 700, 55]))
    expect(story.accounts[1].profit).toBe(-50)
  })

  const onlyFlags = (story, original) => {
    expect(revenue(story)).toEqual(original)
    expect(kinds(story)).toContain('unusual')
    expect(kinds(story)).not.toContain('unit-fixed')
    expect(issue(story, 'unusual').sure.level).toBe('low')
  }
  it('only flags when profit does not fit', () =>
    onlyFlags(storyOf(years(['2020-21', 500, 40], ['2021-22', 6, 45], ['2022-23', 700, 55])), [500, 6, 700]))
  it('only flags the last year, which has one neighbour', () =>
    onlyFlags(storyOf(years(['2020-21', 500, 40], ['2021-22', 600, 45], ['2022-23', 7, 0.5])), [500, 600, 7]))
  it('only flags when there are just two years', () =>
    onlyFlags(storyOf(years(['2020-21', 500, 40], ['2021-22', 6, 0.5])), [500, 6]))
  it('only flags when neighbours are more than two years away', () =>
    onlyFlags(storyOf(years(['2010-11', 500, 40], ['2015-16', 6, 0.5], ['2020-21', 700, 55])), [500, 6, 700]))
  it('only flags when no unit explains the gap', () =>
    onlyFlags(storyOf(years(['2020-21', 5000, 400], ['2021-22', 160, 12], ['2022-23', 5000, 400])), [5000, 160, 5000]))
  it('corrects nothing when good and bad years alternate', () =>
    onlyFlags(storyOf(years(['2018-19', 500, 40], ['2019-20', 5, 0.4], ['2020-21', 600, 45], ['2021-22', 7, 0.5], ['2022-23', 800, 60])), [500, 5, 600, 7, 800]))
  it('leaves ordinary fast growth alone', () => {
    const story = storyOf(years(['2020-21', 10, 1], ['2021-22', 90, 8], ['2022-23', 700, 55]))
    expect(kinds(story)).not.toContain('unusual')
    expect(revenue(story)).toEqual([10, 90, 700])
  })
  it('copes with zero revenue and zero profit', () => {
    const story = storyOf(years(['2020-21', 0, 0], ['2021-22', 5, 0], ['2022-23', 0, -1]))
    expect(revenue(story)).toEqual([0, 5, 0])
    expect(story.summary.join(' ')).not.toMatch(/NaN|Infinity|undefined/)
  })
})

describe('other rules', () => {
  const loan = (id, form, filed, amount = 5000000, lender = 'Any Bank') => ({ id, form, filed, lender, amount_inr: amount })
  it('accepts a loan repaid after it was registered', () =>
    expect(kinds(storyOf([loan('L1', 'Loan registered', '2020-01-01'), loan('L2', 'Loan repaid', '2021-01-01')]))).not.toContain('loan-dates'))
  it('flags a repayment with no matching loan', () =>
    expect(issue(storyOf([loan('L2', 'Loan repaid', '2021-01-01')]), 'loan-dates').title).toContain('no matching loan'))
  it('is less sure about two versions when neither is marked as revised', () => {
    const story = storyOf([accounts('V1', '2020-21', 100, 5), accounts('V2', '2020-21', 110, 6, { filed: '2021-12-01' })])
    expect(story.accounts[0].id).toBe('V2')
    expect(issue(story, 'versions').sure.level).toBe('medium')
  })
  it('keeps both filings when one ID has different contents', () => {
    const story = storyOf([accounts('X1', '2020-21', 100, 5), accounts('X1', '2021-22', 110, 6)])
    expect(story.accounts).toHaveLength(2)
    expect(kinds(story)).toContain('id-clash')
  })
  it('flags accounts filed before their year ended', () =>
    expect(kinds(storyOf([accounts('E1', '2020-21', 100, 5, { filed: '2020-10-30' })]))).toContain('filed-early'))
  it('says when a date could be read two ways', () =>
    expect(issue(storyOf([accounts('D1', '2020-21', 100, 5, { filed: '04/11/2021' })]), 'date-format').sure.level).toBe('medium'))
  it('joins a long run of missing years into one card', () => {
    const story = storyOf([accounts('G1', '1990-91', 100, 5), accounts('G2', '2020-21', 200, 9)])
    expect(story.timeline).toHaveLength(3)
    expect(story.timeline[1].label).toBe('1991-92 to 2019-20')
  })
  it('works with no accounts at all', () => {
    const story = storyOf([{ id: 'N1', form: 'Director left', filed: '2020-01-01', name: 'A' }])
    expect(story.summary[0]).toContain('no accounts')
    expect(story.chart).toEqual([])
  })
  it('shows a kind of filing it has never seen', () =>
    expect(storyOf([{ id: 'U1', form: 'Auditor appointed', filed: '2020-01-01' }]).timeline[0].events[0].text).toBe('Auditor appointed.'))
  it('has no filing IDs or company names in the code', () => {
    for (const name of readdirSync('src/lib')) {
      const code = readFileSync(`src/lib/${name}`, 'utf8').replace(/\/\/.*$/gm, '')
      expect(code, name).not.toMatch(/S1\d{3}|Tarangini|Sample Bank/)
    }
  })
})
