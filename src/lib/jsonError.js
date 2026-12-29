// Returns the line where JSON text stops being valid, or null if it ends too soon.
// Browsers do not agree on whether they report this, so we find it ourselves.
export function findBrokenLine(text) {
  let at = 0
  const stop = () => { throw new Error('broken') }
  const space = () => { while (/[ \t\r\n]/.test(text[at] ?? '')) at++ }
  const take = (pattern) => {
    pattern.lastIndex = at
    const match = pattern.exec(text)
    if (!match) {
      // A quote that opens but never closes means the text was cut off.
      if (/^"[^"\r\n]*$/.test(text.slice(at).trimEnd())) at = text.length
      stop()
    }
    at += match[0].length
  }
  const TEXT = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"/y
  const SIMPLE = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/y

  function items(close, readItem) {
    at++
    space()
    if (text[at] === close) return at++
    for (;;) {
      readItem()
      space()
      if (text[at] === close) return at++
      if (text[at] !== ',') stop()
      at++
      space()
    }
  }
  function value() {
    space()
    if (text[at] === '{') {
      items('}', () => {
        take(TEXT)
        space()
        if (text[at] !== ':') stop()
        at++
        value()
      })
    } else if (text[at] === '[') items(']', value)
    else take(text[at] === '"' ? TEXT : SIMPLE)
  }

  try {
    value()
    space()
  } catch {
    // "at" is where reading stopped.
  }
  return at >= text.trimEnd().length ? null : text.slice(0, at).split('\n').length
}
