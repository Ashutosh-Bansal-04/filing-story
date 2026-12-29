import { day, money } from '../lib/format.js'
import More from './More.jsx'

export default function Timeline({ cards }) {
  return (
    <section aria-labelledby="years-title">
      <h2 id="years-title">Year by year</h2>
      <p className="hint">Financial years, April to March. Events sit in the year they were filed, so the event itself may be earlier.</p>
      <More items={cards} step={15} as="ol" className="years" noun="years">
        {(card) => <Year key={card.year} card={card} />}
      </More>
    </section>
  )
}

function Year({ card: { label, title, accounts: a, missing, events } }) {
  return (
    <li className={`year-card ${missing ? 'missing' : ''}`}>
      <div className="year-name">{label}</div>
      <div className="year-body">
        <h3>{title}</h3>
        {a && (
          <p>
            {(a.corrected || !title.includes(money(a.revenue))) && `Revenue ${money(a.revenue)}${a.corrected ? ' (corrected)' : ''}. `}
            {a.flagged && `${a.profit < 0 ? 'Loss' : 'Profit'} ${money(Math.abs(a.profit))}. Both are shown as filed. `}
            {a.compare.text}
          </p>
        )}
        {missing && <p>We left this gap empty. We do not know whether accounts were filed.</p>}
        {events.length > 0 && (
          <More items={events} step={5} className="events" noun="events">
            {(event) => (
              <li key={event.position}>
                {event.text}{' '}
                <span className="when">Filed {day(event.filed)}, {event.id}.</span>
                {event.issue && <> <a href={`#${event.issue}`}>Dates conflict</a></>}
              </li>
            )}
          </More>
        )}
      </div>
    </li>
  )
}
