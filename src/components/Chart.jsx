import { useEffect, useRef, useState } from 'react'
import { money } from '../lib/format.js'

const PLOT = { revenue: 170, profit: 110 } // bar heights in pixels
const shortYear = (year) => `${String(year % 100).padStart(2, '0')}-${String((year + 1) % 100).padStart(2, '0')}`

export default function Chart({ years }) {
  const withData = years.filter((y) => y.accounts)
  const [picked, setPicked] = useState(withData.at(-1).year)
  const scroller = useRef(null)

  // With many years the chart scrolls sideways. Start at the latest years.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth
  }, [])

  const all = withData.map((y) => y.accounts)
  const inCrores = Math.max(...all.map((a) => Math.max(Math.abs(a.revenue), Math.abs(a.profit)))) >= 10000
  const label = (lakhs) => {
    const value = inCrores ? lakhs / 100 : lakhs
    const size = Math.abs(value)
    return value.toLocaleString('en-IN', { maximumFractionDigits: size >= 100 ? 0 : size >= 1 || size === 0 ? 1 : 2 })
  }
  const mark = (a) => (a.corrected || a.flagged ? 1 : 0)
  const longest = Math.max(...all.flatMap((a) => [label(a.revenue).length + mark(a), label(a.profit).length + mark(a)]))
  const style = { '--years': years.length, '--least': `${Math.max(32, longest * 6.2 + 1)}px` }
  const shared = { years, label, picked, setPicked, style }
  const now = years.find((y) => y.year === picked)

  return (
    <section className="chart" aria-labelledby="chart-title">
      <h2 id="chart-title">Revenue and profit</h2>
      <p className="hint">In ₹ {inCrores ? 'crore' : 'lakh'}, rounded. Pick a year for exact figures.</p>
      <div className="chart-scroll" ref={scroller}>
        <Bars name="Revenue" field="revenue" {...shared} />
        <Bars name="Profit (as filed)" field="profit" showYears {...shared} />
      </div>
      <Legend years={years} />
      <Readout year={now} />
    </section>
  )
}

function Bars({ name, field, years, label, picked, setPicked, style, showYears }) {
  const values = years.filter((y) => y.accounts).map((y) => y.accounts[field])
  const top = Math.max(0, ...values)
  const bottom = Math.max(0, ...values.map((v) => -v))
  const scale = PLOT[field] / (top + bottom || 1)
  const room = { '--above': `${top * scale + 20}px`, '--below': `${bottom ? bottom * scale + 18 : 0}px` }

  return (
    <div className="panel" style={{ ...style, ...room }}>
      <h3><span>{name}</span></h3>
      <div className="columns">
        {years.map(({ year, label: name, accounts: a }) => {
          const value = a?.[field] ?? 0
          const mark = a?.corrected ? '*' : a?.flagged ? '?' : ''
          const kind = [field, field === 'profit' && value < 0 && 'loss', a?.corrected && 'corrected', a?.flagged && 'flagged'].filter(Boolean).join(' ')
          return (
            <button
              key={year}
              type="button"
              className={`column ${picked === year ? 'picked' : ''}`}
              aria-pressed={picked === year}
              aria-label={a ? describe(name, a) : `${name}: accounts not in this data`}
              // The profit row repeats the same buttons, so the keyboard only stops at one row.
              tabIndex={showYears ? -1 : 0}
              aria-hidden={showYears || undefined}
              onClick={() => setPicked(year)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setPicked(year)}
              onFocus={() => setPicked(year)}
            >
              <span className={`plot ${value < 0 ? 'down' : ''}`}>
                {a ? (
                  <>
                    <span className="value">{label(value)}{mark}</span>
                    <span className={`fill ${kind}`} style={{ height: Math.max(2, Math.abs(value) * scale) }} />
                  </>
                ) : (
                  <span className="gap"><span>No data</span></span>
                )}
              </span>
              {showYears && <span className="year">{shortYear(year)}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

const describe = (name, a) =>
  `${name}: revenue ${money(a.revenue)}, ${a.profit < 0 ? `loss ${money(-a.profit)}` : `profit ${money(a.profit)}`}${
    a.corrected ? ', unit corrected by us' : a.flagged ? ', looks unusual' : ''
  }`

function Legend({ years }) {
  const some = (test) => years.some((y) => y.accounts && test(y.accounts))
  const items = [
    some((a) => a.profit < 0) && ['loss', 'Loss'],
    some((a) => a.corrected) && ['corrected', '* Unit corrected by us'],
    some((a) => a.flagged) && ['flagged', '? Looks unusual, shown as filed'],
    years.some((y) => !y.accounts) && ['missing', 'Accounts not in this data'],
  ].filter(Boolean)
  if (!items.length) return null
  return (
    <ul className="legend">
      {items.map(([kind, text]) => <li key={kind}><span className={`key ${kind}`} />{text}</li>)}
    </ul>
  )
}

function Readout({ year: { label, accounts: a } }) {
  return (
    <div className="readout" aria-live="polite">
      <strong>{label}</strong>
      {a ? (
        <>
          <span>Revenue {money(a.revenue)}</span>
          <span>{a.profit < 0 ? `Loss ${money(-a.profit)}` : `Profit ${money(a.profit)}`}</span>
          <span className="readout-note">
            {a.corrected
              ? `Filed as ${a.raw.revenue} and ${a.raw.profit} ${a.unit}. We read it as ${a.unitUsed}.`
              : a.compare.text}
          </span>
        </>
      ) : (
        <span className="readout-note">Accounts are not in this data. We did not estimate them.</span>
      )}
    </div>
  )
}
