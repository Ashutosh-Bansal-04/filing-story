import More from './More.jsx'

export default function Issues({ main, small }) {
  return (
    <section id="problems" aria-labelledby="problems-title">
      <h2 id="problems-title">Problems in the data</h2>
      {main.length === 0 && <p className="hint">Our checks found no major problems. That does not prove the filings are correct.</p>}
      {main.length > 0 && (
        <More items={main} step={10} className="issues" noun="problems">{(issue) => <Issue key={issue.key} issue={issue} />}</More>
      )}
      {small.length > 0 && (
        <details>
          <summary>Smaller notes about the data ({small.length})</summary>
          <ul className="issues">{small.map((issue) => <Issue key={issue.key} issue={issue} />)}</ul>
        </details>
      )}
    </section>
  )
}

function Issue({ issue }) {
  return (
    <li id={issue.key} className="issue">
      <h3>{issue.title}</h3>
      <dl>
        <dt>What we found</dt><dd>{issue.found}</dd>
        <dt>What we did</dt><dd>{issue.did}</dd>
        <dt>How sure we are</dt>
        <dd><span className={`sure ${issue.sure.level}`}>{issue.sure.label}</span> {issue.sure.why}</dd>
      </dl>
    </li>
  )
}
