import { doc } from 'prettier'

const { label, line } = doc.builders
const { printDocToString } = doc.printer
const { mapDoc } = doc.utils

// Mark parentheses with private use characters that take their place, and
// hugging levels with three control characters, which take no width, cycling
// through them, so that `printRoot()` can tell their lines apart.
const firstMarker = 0xe000
const markerCount = 6400
const markerPattern = /[\ue000-\uf8ff]/
const firstHuggingMarker = 0x80
const huggingMarkerCount = 32 ** 3
const huggingMarkerPattern = /[\u0080-\u009f]/g
const anyMarkerPattern = /[\u0080-\u009f\ue000-\uf8ff]/
const hasMarkersInSource = new WeakMap()
let markerIndex = 0
let huggingMarkerIndex = 0
let hasMarkers = false
// The hugging levels being printed, innermost last, and the parentheses and
// other nodes between them, see `markLine()`.
const scopes = []

// Marking isn't safe in code that contains the characters already.
function canMark(options) {
  if (!hasMarkersInSource.has(options)) {
    hasMarkersInSource.set(options, anyMarkerPattern.test(options.originalText))
  }
  return !hasMarkersInSource.get(options)
}

// Prints `(` and the rest of the parenthesized content after a line break,
// marked so that `printRoot()` can move `(` up onto the line before, which
// ends with the operator, once the content breaks.
export function markParenthesis([, ...content], options) {
  if (!canMark(options)) {
    return [line, '(', ...content]
  }
  const marker = String.fromCharCode(firstMarker + markerIndex)
  markerIndex = (markerIndex + 1) % markerCount
  hasMarkers = true
  return [label({ marker }, line), marker, ...content]
}

// Prints a hugging level, and its broken form for `printRoot()` to use instead
// if a line inside it breaks for width: the next run reads such a line break as
// written, and breaks the level. Prettier can't decide this while printing, as
// it never looks past the next line break, which for a hugging level is inside
// its broken operand. `printLevel()` is called with `isBroken`.
export function printHugging(printLevel, level, options) {
  if (!canMark(options)) {
    return printLevel(false)
  }
  const marker = String.fromCharCode(
    ...[1024, 32, 1].map(
      place => (
        firstHuggingMarker + (Math.floor(huggingMarkerIndex / place) % 32)
      )
    )
  )
  huggingMarkerIndex = (huggingMarkerIndex + 1) % huggingMarkerCount
  hasMarkers = true
  // Print the hugging form first, so that the nodes inside it, which both
  // forms share, mark their lines:
  const hugging = printScoped(
    { marker, canHugBrokenLevels: level.canHugBrokenLevels },
    () => printLevel(false)
  )
  return label({ huggingMarker: marker, broken: printLevel(true) }, hugging)
}

// Prints a level in parentheses: a line that breaks inside it only concerns the
// hugging levels around it that can't hug a level breaking in parentheses.
export const printInParentheses = print =>
  printScoped({ isParentheses: true }, print)

// Prints a node that isn't binaryish: a line that breaks inside it concerns no
// hugging level around it.
export const printOpaque = print => printScoped({ isOpaque: true }, print)

function printScoped(scope, print) {
  if (scope.marker || scopes.length > 0) {
    scopes.push(scope)
    try {
      return print()
    } finally {
      scopes.pop()
    }
  }
  return print()
}

// Marks a line that only breaks for width with the hugging levels that its
// line break concerns, see `printHugging()`.
export function markLine(lineDoc) {
  let markers = ''
  let isInParentheses = false
  for (const scope of scopes.toReversed()) {
    if (scope.isOpaque) {
      break
    } else if (scope.isParentheses) {
      isInParentheses = true
    } else if (!isInParentheses || !scope.canHugBrokenLevels) {
      markers += scope.marker
    }
  }
  return markers ? [lineDoc, markers] : lineDoc
}

// Lays out the doc of a whole file, breaks the hugging levels in which a line
// breaks for width, and moves each marked `(` that ends up alone on its line
// onto the line before, unless that line ends in a comment. Prettier can't do
// this while printing, as it never looks past the next line break: whether `(`
// breaks is only decided after the line before it.
export function printRoot(rootDoc, options) {
  if (hasMarkers) {
    hasMarkers = false
    let lines = printLines(rootDoc, options)
    // Repeat, as a level that breaks can make the one around it overflow. The
    // nodes inside a broken level keep its marker, so it only counts once, and
    // its broken form may hold hugging forms of levels that broke already:
    const broken = new Set()
    const breakLevels = part =>
      broken.has(part.label?.huggingMarker)
        ? mapDoc(part.label.broken, breakLevels)
        : part
    for (
      let overflowing = getOverflowingLevels(lines, broken);
      overflowing.size > 0;
      overflowing = getOverflowingLevels(lines, broken)
    ) {
      for (const marker of overflowing) {
        broken.add(marker)
      }
      rootDoc = mapDoc(rootDoc, breakLevels)
      lines = printLines(rootDoc, options)
    }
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
        : part.type === 'label' && part.label.huggingMarker
          ? part.contents
          : typeof part === 'string' && anyMarkerPattern.test(part)
            ? part
                .replace(huggingMarkerPattern, '')
                .replace(new RegExp(markerPattern, 'g'), '(')
            : part
    )
  }
  return rootDoc
}

const printLines = (rootDoc, options) =>
  printDocToString(rootDoc, options).formatted.split('\n')

// Returns the markers of the hugging levels not broken yet that lines start
// with: their lines break for width.
function getOverflowingLevels(lines, broken) {
  const overflowing = new Set()
  for (const text of lines) {
    const markers = text.trimStart().match(/^[\u0080-\u009f]+/)?.[0] ?? ''
    for (const marker of markers.match(/.../g) ?? []) {
      if (!broken.has(marker)) {
        overflowing.add(marker)
      }
    }
  }
  return overflowing
}
