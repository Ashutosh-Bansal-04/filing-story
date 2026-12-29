import { describe, expect, it, test } from 'vitest'
import { loadFilings } from '../src/lib/loadFilings.js'
import { accounts, file } from './helpers.js'

const error = (text) => {
  const result = loadFilings(text)
  expect(result.ok).toBe(false)
  for (const part of ['title', 'detail', 'fix']) expect(result.error[part]).toBeTruthy()
  return result.error
}

describe('bad inputs get a clear message', () => {
  test.each([['empty text', ''], ['only spaces', '  \n '], ['nothing', undefined]])('%s', (_, text) =>
    expect(error(text).title).toBe('There is nothing to read yet'))
  it('broken JSON, with the line number', () => {
    const result = error('{\n  "company": "A",\n  "filings": [}\n')
    expect(result.title).toBe('This is not complete JSON')
    expect(result.detail).toContain('line 3')
  })
  it('JSON cut off half way', () => {
    const result = error(file([accounts('A1', '2020-21', 1, 1)]).slice(0, -20))
    expect(result.title).toBe('This is not complete JSON')
    expect(result.detail).toContain('stops before the end')
  })
  it('a missing comma', () => expect(error('{\n"company": "A"\n"filings": []}').detail).toContain('line 3'))
  test.each(['[]', 'null', '42', '"text"'])('JSON that is not an object: %s', (text) => expect(error(text).title).toContain('different layout'))
  it('missing company', () => expect(error('{"filings":[{}]}').detail).toContain('"company"'))
  it('missing filings', () => expect(error('{"company":"A"}').detail).toContain('"filings"'))
  it('no filings in the list', () => expect(error(file([])).title).toBe('There are no filings in this file'))
  test.each(['id', 'form', 'filed', 'financial_year', 'unit', 'revenue', 'profit'])('accounts without %s', (field) => {
    const filing = accounts('A1', '2020-21', 1, 1)
    delete filing[field]
    const result = error(file([filing]))
    expect(result.title).toBe('Some required fields are missing')
    expect(result.problems[0]).toContain(`"${field}"`)
  })
  it('missing name on a director filing', () =>
    expect(error(file([{ id: 'D1', form: 'Director left', filed: '2020-01-01' }])).problems[0]).toBe('Filing D1: missing "name".'))
  it('unknown unit', () => {
    const result = error(file([accounts('A1', '2020-21', 1, 1, { unit: 'dollars' })]))
    expect(result.title).toBe('We do not know one of the units')
    expect(result.problems[0]).toContain('"dollars"')
  })
  test.each([['2020-02-31'], ['10/29/2019'], ['yesterday'], [20200101]])('date %s', (filed) =>
    expect(error(file([accounts('A1', '2020-21', 1, 1, { filed })])).problems[0]).toContain('not one we can read'))
  test.each(['2020', '2020-23', 'FY21'])('financial year %s', (financial_year) =>
    expect(error(file([accounts('A1', '2020-21', 1, 1, { financial_year })])).problems[0]).toContain('not a financial year'))
  it('a number written as text', () =>
    expect(error(file([accounts('A1', '2020-21', '1,200', 1)])).problems[0]).toContain('plain number'))
  it('a filing that is not an object', () => expect(error(file([null])).problems[0]).toContain('Filing number 1'))
  it('lists every bad filing', () =>
    expect(error(file([accounts('A1', '2020-21', 1, 1, { unit: 'x' }), accounts('A2', '2021-22', 1, 1, { unit: 'y' })])).problems).toHaveLength(2))
})
