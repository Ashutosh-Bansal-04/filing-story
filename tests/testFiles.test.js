// The files people are told to try in the README must keep working.
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { storyOf } from './helpers.js'

const open = (name) => storyOf(readFileSync(`test-files/${name}`, 'utf8'))

it('test-negative-revenue.json', () =>
  expect(open('test-negative-revenue.json').warning).toEqual(['2020-21 revenue is negative']))
it('test-misleading-summary.json', () => {
  const story = open('test-misleading-summary.json')
  expect(story.summary[0]).toBe('Revenue grew from ₹2.5 crore in 2021-22 to ₹3 crore in 2022-23.')
  expect(story.warning).toEqual(['2023-24 revenue looks unusual'])
})
