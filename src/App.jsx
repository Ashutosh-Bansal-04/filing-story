import { useEffect, useMemo, useRef, useState } from 'react'
import tarangini from './data/filings.json?raw'
import { loadFilings } from './lib/loadFilings.js'
import { buildStory } from './lib/buildStory.js'
import { count, day, keepYears } from './lib/format.js'
import Chart from './components/Chart.jsx'
import Issues from './components/Issues.jsx'
import Loader from './components/Loader.jsx'
import Tables from './components/Tables.jsx'
import Timeline from './components/Timeline.jsx'

const sample = loadFilings(tarangini).data

export default function App() {
  const [data, setData] = useState(sample)
  const [loads, setLoads] = useState(0) // a new number resets the page for each file
  const [loaderOpen, setLoaderOpen] = useState(false)
  const heading = useRef(null)
  const story = useMemo(() => buildStory(data), [data])

  useEffect(() => {
    document.title = `${story.company}: company story`
  }, [story.company])

  function show(next) {
    setData(next)
    setLoads((n) => n + 1)
    setLoaderOpen(false)
    window.scrollTo?.(0, 0)
    heading.current?.focus()
  }

  return (
    <>
      <header className="bar">
        <div className={`wrap bar-inner ${data !== sample ? 'loaded' : ''}`}>
          <span className="product">Company story</span>
          <div className="bar-actions">
            {data !== sample && (
              <button className="button quiet" onClick={() => show(sample)}>Back to sample</button>
            )}
            <button className="button" onClick={() => setLoaderOpen(true)}>Open another file</button>
          </div>
        </div>
      </header>

      <main className="wrap" key={loads}>
        <section className="intro">
          <h1 ref={heading} tabIndex={-1} className={story.company.length > 60 ? 'long' : ''}>{story.company}</h1>
          <p className="meta">
            Data up to {day(story.dataUpTo)}, from {count(story.filings.length, 'filing')}
            {story.duplicatesRemoved > 0 && ` (${count(story.duplicatesRemoved, 'duplicate')} removed)`}.
            {story.note && <> <span className="note">{story.note}</span></>}
          </p>
          <p className="summary">{keepYears(story.summary.join(' '))}</p>
          {story.warning.length > 0 && (
            <p className="warning">
              <WarningIcon />
              <span>
                <strong>Before you rely on this:</strong> {keepYears(story.warning.join('; '))}.{' '}
                <a href="#problems">See what we did</a>
              </span>
            </p>
          )}
        </section>

        {story.chart.length > 0 && <Chart years={story.chart} />}
        <Timeline cards={story.timeline} />
        <Issues main={story.mainIssues} small={story.smallIssues} />
        <Tables story={story} />
      </main>

      <footer className="wrap foot">
        <p>
          Every number comes from the filings in the loaded file. Corrected figures are marked. This is a take-home
          project made for FileSure, not an official FileSure page, and not legal or financial advice.
        </p>
      </footer>

      {loaderOpen && <Loader onLoad={show} onClose={() => setLoaderOpen(false)} />}
    </>
  )
}

function WarningIcon() {
  return (
    <svg className="warning-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 2.5 18.5 17h-17z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M10 8v4M10 14.2v.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}
