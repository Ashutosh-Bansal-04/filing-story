import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../src/App.jsx'
import { accounts, file } from './helpers.js'

window.scrollTo = () => {} // jsdom has no scrolling
afterEach(cleanup)
const heading = (name) => screen.queryByRole('heading', { level: 1, name })
const TARANGINI = 'Tarangini Packaging Private Limited'

async function open() {
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: 'Open another file' }))
  return user
}
async function paste(user, text) {
  const box = screen.getByLabelText('Or paste the JSON')
  await user.clear(box)
  if (text) { await user.click(box); await user.paste(text) }
  await user.click(screen.getByRole('button', { name: 'Show the story' }))
}

describe('page', () => {
  it('opens with the sample: summary first, then the warning, then the chart', () => {
    render(<App />)
    expect(heading(TARANGINI)).toBeTruthy()
    const text = document.body.textContent
    const order = ['Revenue grew from', 'Before you rely on this', 'Revenue and profit', 'Year by year', 'Problems in the data', 'Check the numbers'].map((t) => text.indexOf(t))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(order).not.toContain(-1)
  })
  it('keeps the smaller problems closed until opened', () => {
    render(<App />)
    const small = screen.getByText(/Smaller notes about the data/).closest('details')
    expect(small.open).toBe(false)
    expect(within(small).getByText('Figures are filed in different units')).toBeTruthy()
  })
  it('loads pasted JSON and can go back to the sample', async () => {
    const user = await open()
    await paste(user, file([accounts('A1', '2020-21', 100, 5)], 'Another Limited'))
    expect(heading('Another Limited')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Back to sample' }))
    expect(heading(TARANGINI)).toBeTruthy()
  })
  it('loads an uploaded file', async () => {
    const user = await open()
    const upload = new File([file([accounts('A1', '2020-21', 100, 5)], 'Uploaded Limited')], 'filings.json', { type: 'application/json' })
    await user.upload(screen.getByLabelText(/Choose a .json file/), upload)
    expect(await screen.findByRole('heading', { level: 1, name: 'Uploaded Limited' })).toBeTruthy()
  })
  it('resets the chart when the next file has the same name and size but other years', async () => {
    const user = await open()
    await paste(user, file([accounts('A1', '2020-21', 100, 5)], 'Same Limited'))
    await user.click(screen.getByRole('button', { name: 'Open another file' }))
    await paste(user, file([accounts('A1', '2010-11', 100, 5)], 'Same Limited'))
    expect(document.querySelector('.readout').textContent).toContain('2010-11')
  })
  it('shows an error, keeps the old story, and recovers', async () => {
    const user = await open()
    await paste(user, '')
    expect(screen.getByRole('alert').textContent).toContain('nothing to read yet')
    await paste(user, '{"company": ')
    expect(screen.getByRole('alert').textContent).toContain('not complete JSON')
    expect(heading(TARANGINI)).toBeTruthy()
    await paste(user, file([accounts('A1', '2020-21', 100, 5)], 'Fixed Limited'))
    expect(heading('Fixed Limited')).toBeTruthy()
  })
  it('shows 300 filings in steps, not all at once', async () => {
    const user = await open()
    const many = Array.from({ length: 300 }, (_, i) => ({ id: `B${i}`, form: 'Director joined', filed: '2020-05-01', name: `Person ${i}` }))
    await paste(user, file(many, 'Busy Limited'))
    expect(heading('Busy Limited')).toBeTruthy()
    expect(screen.getAllByText(/joined as a director/)).toHaveLength(5)
    expect(document.querySelectorAll('.all-filings li')).toHaveLength(25)
  })
  it('does not run HTML inside a name', async () => {
    const user = await open()
    await paste(user, file([accounts('A1', '2020-21', 100, 5)], '<img src=x onerror=alert(1)>'))
    expect(document.querySelector('h1 img')).toBeNull()
  })
})
