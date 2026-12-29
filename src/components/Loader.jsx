import { useEffect, useRef, useState } from 'react'
import { loadFilings } from '../lib/loadFilings.js'

const MAX_MB = 5
const EXAMPLE = `{
  "company": "Example Private Limited",
  "filings": [
    {
      "id": "A1",
      "form": "Accounts",
      "filed": "2024-10-30",
      "financial_year": "2023-24",
      "unit": "lakhs",
      "revenue": 120.5,
      "profit": 9.2
    }
  ]
}`

export default function Loader({ onLoad, onClose }) {
  const dialog = useRef(null)
  const errorBox = useRef(null)
  const [text, setText] = useState('')
  const [error, setError] = useState(null)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const element = dialog.current
    if (element.showModal) element.showModal()
    else element.setAttribute('open', '')
  }, [])
  useEffect(() => {
    errorBox.current?.scrollIntoView?.({ block: 'nearest' })
  }, [error])

  function read(value) {
    const result = loadFilings(value)
    if (result.ok) onLoad(result.data)
    else setError(result.error)
  }

  async function readFile(file) {
    if (!file) return
    if (file.size > MAX_MB * 1024 * 1024) {
      return setError({ title: 'This file is too large', detail: `It is over ${MAX_MB} MB.`, fix: 'Choose a file with filings for one company.', problems: [] })
    }
    try {
      read(await file.text())
    } catch {
      setError({ title: 'We could not open this file', detail: 'Your browser could not read it.', fix: 'Try again, or paste the contents instead.', problems: [] })
    }
  }

  return (
    <dialog
      ref={dialog}
      className="loader"
      aria-labelledby="loader-title"
      onClose={onClose}
      onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); readFile(e.dataTransfer.files[0]) }}
    >
      <div className="loader-head">
        <h2 id="loader-title">Open another filings file</h2>
        <button type="button" className="button quiet" onClick={onClose}>Close</button>
      </div>
      <p className="hint">The file stays in your browser. Nothing is uploaded to a server.</p>

      {error && (
        <div className="error" role="alert" ref={errorBox}>
          <strong>{error.title}</strong>
          <p>{error.detail}</p>
          {error.problems.length > 0 && (
            <ul>
              {error.problems.slice(0, 5).map((p, i) => <li key={i}>{p}</li>)}
              {error.problems.length > 5 && <li>And {error.problems.length - 5} more like these.</li>}
            </ul>
          )}
          <p>{error.fix}</p>
        </div>
      )}

      <label className={`drop ${dragging ? 'over' : ''}`}>
        <span><strong>Choose a .json file</strong> or drop it here</span>
        <input
          type="file"
          accept=".json,application/json,text/plain"
          onChange={(e) => { readFile(e.target.files[0]); e.target.value = '' }}
        />
      </label>

      <form onSubmit={(e) => { e.preventDefault(); read(text) }}>
        <label htmlFor="paste">Or paste the JSON</label>
        <textarea id="paste" rows={6} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="button" type="submit">Show the story</button>
      </form>

      <details>
        <summary>Example format</summary>
        <pre>{EXAMPLE}</pre>
      </details>
    </dialog>
  )
}
