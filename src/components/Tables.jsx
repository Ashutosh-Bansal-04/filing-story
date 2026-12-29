import { yearLabel } from '../lib/normalise.js'
import { day, exact } from '../lib/format.js'
import More from './More.jsx'

const lakhs = (value) => value.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 5 })

export default function Tables({ story: { chart, accounts, filings } }) {
  // One row per year, with replaced versions under the one we used.
  const rows = chart.flatMap(({ year, accounts: a }) =>
    a ? [{ year, a }, ...a.replaced.map((old) => ({ year, a: old, old: true }))] : [{ year }],
  )
  return (
    <section aria-labelledby="table-title">
      <h2 id="table-title">Check the numbers</h2>
      {accounts.length > 0 && (
        <details>
          <summary>Revenue and profit, as filed and in lakhs</summary>
          <table className="numbers">
            <thead>
              <tr><th>Year</th><th>Filing</th><th>As filed</th><th>Revenue (₹ lakh)</th><th>Profit (₹ lakh)</th><th>Note</th></tr>
            </thead>
            <tbody>
              {rows.map(({ year, a, old }) => a ? (
                <tr key={a.position} className={old ? 'old' : ''}>
                  <th scope="row">{yearLabel(year)}</th>
                  <td data-label="Filing">{a.id}</td>
                  <td data-label="As filed">{exact(a.raw.revenue)} and {exact(a.raw.profit)} {a.raw.unit}</td>
                  <td data-label="Revenue (₹ lakh)" className="num">{lakhs(a.revenue)}</td>
                  <td data-label="Profit (₹ lakh)" className="num">{lakhs(a.profit)}</td>
                  <td data-label="Note">{old ? 'Not used, another version replaced it' : a.corrected ? `Corrected: read as ${a.unitUsed}` : a.flagged ? 'Looks unusual, not changed' : a.partYear ? 'Part-year' : a.replaced.length ? 'Version we used' : ''}</td>
                </tr>
              ) : (
                <tr key={`gap-${year}`} className="none">
                  <th scope="row">{yearLabel(year)}</th>
                  <td colSpan={5}>Accounts not in this data</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      <details>
        <summary>Every filing, by date ({filings.length.toLocaleString('en-IN')})</summary>
        <More items={filings} step={25} className="all-filings" noun="filings">
          {(f) => (
            <li key={f.position}>
              <span className="filing-date">{day(f.filed)}</span>
              <span>{f.form}{f.year !== null && ` for ${yearLabel(f.year)}`}</span>
              <span className="when">{f.id}{f.copies && `, listed ${f.copies.length + 1} times`}</span>
            </li>
          )}
        </More>
      </details>
    </section>
  )
}
