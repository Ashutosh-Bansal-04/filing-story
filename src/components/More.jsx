import { useState } from 'react'

// Shows a long list in steps, so 100+ filings never flood the page.
export default function More({ items, step, children, as: Tag = 'ul', className, noun = 'more' }) {
  const [shown, setShown] = useState(step)
  const left = items.length - shown
  return (
    <>
      <Tag className={className}>{items.slice(0, shown).map(children)}</Tag>
      {left > 0 && (
        <button type="button" className="button quiet more" onClick={() => setShown(shown + Math.max(step, 25))}>
          Show {Math.min(left, Math.max(step, 25))} more{noun === 'more' ? '' : ` ${noun}`} ({left} left)
        </button>
      )}
    </>
  )
}
