// Problems found by hand-testing the page. Written before the fixes.
// 16 failed on the old code. The other 3 guard things that were already right.
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../src/App.jsx'
import { accounts, file, issue, storyOf } from './helpers.js'

window.scrollTo = () => {}
afterEach(cleanup)

const years = (...rows) => rows.map(([y, rev, profit], i) => accounts(`A${i + 1}`, y, rev, profit))
const flagged = (story) => story.accounts.filter((a) => a.flagged).map((a) => a.revenue)
const revenue = (story) => story.accounts.map((a) => a.revenue)
const summary = (story) => story.summary.join(' ')
const box = (story) => story.warning.join('; ')

async function show(filings) {
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Open another file' }))
  await user.click(screen.getByLabelText('Or paste the JSON'))
  await user.paste(file(filings))
  await user.click(screen.getByRole('button', { name: 'Show the story' }))
}

describe('1. one filing count everywhere', () => {
  it('sample: 18 at the top and in the list, and says a duplicate was removed', () => {
    render(<App />)
    expect(document.querySelector('.meta').textContent).toContain('from 18 filings (1 duplicate removed)')
    expect(screen.getByText('Every filing, by date (18)')).toBeTruthy()
  })
  it('another file: counts two extra copies', async () => {
    const one = accounts('A1', '2020-21', 100, 5)
    await show([one, one, one, accounts('A2', '2021-22', 110, 6)])
    expect(document.querySelector('.meta').textContent).toContain('from 2 filings (2 duplicates removed)')
    expect(screen.getByText('Every filing, by date (2)')).toBeTruthy()
  })
})

describe('2. negative revenue', () => {
  const one = () => storyOf(years(['2020-21', -50, 1]))
  it('is flagged, shown as filed and named in the yellow box', () => {
    const story = one()
    expect(flagged(story)).toEqual([-50])
    expect(story.accounts[0].corrected).toBe(false)
    expect(issue(story, 'negative-revenue').found).toContain('-50 lakhs')
    expect(box(story)).toContain('2020-21 revenue is negative')
  })
  it('is flagged next to ordinary years, and left out of the headline', () => {
    const story = storyOf(years(['2020-21', 100, 5], ['2021-22', 120, 6], ['2022-23', -50, 1]))
    expect(flagged(story)).toEqual([-50])
    expect(story.summary[0]).toBe('Revenue grew from ₹1 crore in 2020-21 to ₹1.2 crore in 2021-22.')
  })
  it('is not drawn as a loss in the chart', async () => {
    await show(years(['2020-21', -50, 1]))
    expect(document.querySelector('.fill.revenue').className).not.toContain('loss')
    expect(document.querySelector('.legend').textContent).not.toContain('Loss')
  })
})

describe('3. headline uses reliable years only', () => {
  it('250, 300, 1.9: compares 250 with 300 and mentions 2023-24 separately', () => {
    const story = storyOf(years(['2021-22', 250, 10], ['2022-23', 300, 12], ['2023-24', 1.9, 0.05]))
    expect(story.summary[0]).toBe('Revenue grew from ₹2.5 crore in 2021-22 to ₹3 crore in 2022-23.')
    expect(story.summary.slice(1).join(' ')).toMatch(/2023-24.*₹1\.9 lakh.*unusual/)
    expect(summary(story)).not.toContain('every year on file')
  })
  it('does the same when the first year is the odd one', () => {
    const story = storyOf(years(['2021-22', 1.9, 0.05], ['2022-23', 250, 10], ['2023-24', 300, 12]))
    expect(story.summary[0]).toBe('Revenue grew from ₹2.5 crore in 2022-23 to ₹3 crore in 2023-24.')
  })
  it('gives no trend when no year is reliable', () => {
    for (const story of [storyOf(years(['2020-21', 500, 40], ['2021-22', 6, 0.5])), storyOf(years(['2020-21', -50, 1]))]) {
      expect(summary(story)).not.toMatch(/grew|fell|made a profit|Revenue was/)
      expect(story.summary[0]).toContain('cannot')
    }
  })
  it('does not call a loss the only one when an unusual year also has a loss', () => {
    const story = storyOf(years(['2020-21', 250, -10], ['2021-22', 300, 12], ['2022-23', 1.9, -2]))
    expect(summary(story)).not.toContain('only loss')
  })
})

describe('4. flags the year that does not fit', () => {
  it.each([
    ['last year', [250, 300, 1.9], [1.9]],
    ['first year', [1.9, 250, 300], [1.9]],
    ['too large', [250, 300, 31000], [31000]],
    ['good and bad years alternate', [500, 5, 600, 7, 800], [5, 7]],
    ['two years, no way to tell', [500, 6], [500, 6]],
    ['two against two, no way to tell', [5, 6, 500, 600], [5, 6, 500, 600]],
  ])('%s: %j flags %j', (_, values, expected) => {
    const story = storyOf(years(...values.map((v, i) => [`${2015 + i}-${16 + i}`, v, 1])))
    expect(flagged(story)).toEqual(expected)
    expect(revenue(story)).toEqual(values)
  })
  it('says that it cannot tell which year is wrong', () =>
    expect(issue(storyOf(years(['2020-21', 500, 40], ['2021-22', 6, 0.5])), 'unusual').sure.why).toContain('cannot tell which'))
  it('names one marked year in the yellow box, and counts many', () => {
    expect(box(storyOf(years(['2021-22', 250, 10], ['2022-23', 300, 12], ['2023-24', 1.9, 0.05])))).toContain('2023-24 revenue looks unusual')
    expect(box(storyOf(years(['2020-21', 5, 1], ['2021-22', 6, 1], ['2022-23', 500, 1], ['2023-24', 600, 1])))).toContain('4 years look unusual')
  })
  it('counts negative and out-of-scale years together, to match the chart', () => {
    const story = storyOf(years(['2018-19', 250, 10], ['2019-20', 300, 12], ['2020-21', 310, 12], ['2021-22', 2, 0.1], ['2022-23', 3, 0.1], ['2023-24', -5, 1]))
    expect(flagged(story)).toHaveLength(3)
    expect(box(story)).toContain('3 years look unusual, including negative revenue in 2023-24')
  })
  it('marks only the odd year on the chart', async () => {
    await show(years(['2021-22', 250, 10], ['2022-23', 300, 12], ['2023-24', 1.9, 0.05]))
    const marks = [...document.querySelectorAll('.panel:first-child .value')].map((v) => v.textContent)
    expect(marks).toEqual(['250', '300', '1.9?'])
  })
})

it("Tarangini's story, figures and issues are exactly as approved", () => {
  const { chart, summary, warning, timeline, mainIssues, smallIssues } = storyOf(readFileSync('src/data/filings.json', 'utf8'))
  expect(chart.map((y) => y.accounts && [y.accounts.revenue, y.accounts.profit])).toEqual([
    [18.4, -3.1], [96.4, 4.1], [214.7, 18.2], [198.3, -22.6], null, [412.9, 29.8], [638, 54], [891, 77], [1124.6, 102.3],
  ])
  expect(summary).toEqual([
    'Revenue grew from ₹18.4 lakh in its first part-year (2016-17) to ₹11.25 crore in 2024-25.',
    'Its biggest loss was ₹22.6 lakh in 2019-20.',
    'It has made a profit in every year on file since 2021-22.',
  ])
  expect(warning).toEqual(['we corrected the unit for 2023-24', '2020-21 accounts are missing', 'the loan records conflict'])
  expect([timeline.length, mainIssues.length, smallIssues.length]).toEqual([9, 6, 6])
})
