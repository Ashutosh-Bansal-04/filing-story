import { loadFilings } from '../src/lib/loadFilings.js'
import { buildStory } from '../src/lib/buildStory.js'

export const accounts = (id, year, revenue, profit, more = {}) => ({
  id,
  form: 'Accounts',
  filed: `${Number(year.slice(0, 4)) + 1}-10-30`,
  financial_year: year,
  unit: 'lakhs',
  revenue,
  profit,
  ...more,
})
export const file = (filings, company = 'Test Limited') => JSON.stringify({ company, filings })

export function storyOf(text) {
  const result = loadFilings(typeof text === 'string' ? text : file(text))
  if (!result.ok) throw new Error(JSON.stringify(result.error))
  return buildStory(result.data)
}
export const kinds = (story) => [...story.mainIssues, ...story.smallIssues].map((i) => i.kind)
export const issue = (story, kind) => [...story.mainIssues, ...story.smallIssues].find((i) => i.kind === kind)
