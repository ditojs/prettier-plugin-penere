import { doc } from 'prettier'

const { label, line } = doc.builders
const { printDocToString } = doc.printer
const { mapDoc } = doc.utils

// Mark parentheses with private use characters, cycling through them, so that
// `printRoot()` can tell their lines apart.
const firstMarker = 0xe000
const markerCount = 6400
const markerPattern = /[\ue000-\uf8ff]/
const hasMarkersInSource = new WeakMap()
let markerIndex = 0
let hasMarkers = false

// Prints `(` and the rest of the parenthesized content after a line break,
// marked so that `printRoot()` can move `(` up onto the line before, which
// ends with the operator, once the content breaks.
export function markParenthesis([, ...content], options) {
  // Marking isn't safe in code that contains the characters already:
  if (!hasMarkersInSource.has(options)) {
    hasMarkersInSource.set(options, markerPattern.test(options.originalText))
  }
  if (hasMarkersInSource.get(options)) {
    return [line, '(', ...content]
  }
  const marker = String.fromCharCode(firstMarker + markerIndex)
  markerIndex = (markerIndex + 1) % markerCount
  hasMarkers = true
  return [label({ marker }, line), marker, ...content]
}

// Lays out the doc of a whole file and moves each marked `(` that ends up
// alone on its line onto the line before, unless that line ends in a comment.
// Prettier can't do this while printing, as it never looks past the next line
// break: whether `(` breaks is only decided after the line before it.
export function printRoot(rootDoc, options) {
  if (hasMarkers) {
    hasMarkers = false
    const { formatted } = printDocToString(rootDoc, options)
    const lines = formatted.split('\n')
    const joined = new Set(
      lines
        .map(text => text.trim())
        .filter(
          (text, index) => (
            index > 0 &&
            text.length === 1 &&
            markerPattern.test(text) &&
            !/\/\/|\*\/$/.test(lines[index - 1].trimEnd())
          )
        )
    )
    return mapDoc(rootDoc, part =>
      part.type === 'label' && part.label.marker
        ? joined.has(part.label.marker)
          ? ' '
          : part.contents
        : typeof part === 'string' && markerPattern.test(part)
          ? part.replace(new RegExp(markerPattern, 'g'), '(')
          : part
    )
  }
  return rootDoc
}
