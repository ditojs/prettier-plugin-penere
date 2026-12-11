import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import * as prettier from 'prettier'
import penere from '../src/index.js'

// Openers that break for width move up onto their operator's line after
// layout, see `printRoot()`. These cases go beyond the fixtures.

const options = { parser: 'babel', plugins: [penere] }

const brokenOpener = [
  'const value = firstOperandName && (thirdOperandName || fourthOperandName ||',
  '  fifthOperandName || sixthOperandName)',
  ''
].join('\n')

describe('openers moved up after layout', () => {
  test('keep the cursor on its code', async () => {
    const cursorOffset = brokenOpener.indexOf('sixthOperandName')
    const result = await prettier.formatWithCursor(brokenOpener, {
      ...options,
      cursorOffset
    })
    assert.match(result.formatted, /firstOperandName && \(\n/)
    assert.equal(
      result.formatted.slice(result.cursorOffset).split('\n')[0],
      'sixthOperandName'
    )
  })

  test('leave blank lines in embedded code empty', async () => {
    const markdown = [
      '- Item',
      '',
      '  ```js',
      '  const first = 1',
      '',
      '  ' + brokenOpener.replace(/\n {2}/, '\n    '),
      '  ```',
      ''
    ].join('\n')
    const formatted = await prettier.format(markdown, {
      ...options,
      parser: 'markdown'
    })
    assert.match(formatted, /firstOperandName && \(\n/)
    assert.match(formatted, /const first = 1;\n\n {2}const value/)
  })

  test("don't move up behind a line comment", async () => {
    const input = [
      'const value = firstOperandName && // Reason',
      '  (thirdOperandName || fourthOperandName || fifthOperandName || sixthOperandName)',
      ''
    ].join('\n')
    const formatted = await prettier.format(input, options)
    assert.match(formatted, /firstOperandName && \/\/ Reason\n {2}\(\n/)
  })

  test("don't change code that contains private use characters", async () => {
    const input = `const mark = '\ue000'\n${brokenOpener}`
    const formatted = await prettier.format(input, options)
    assert.match(formatted, /const mark = "\ue000";/)
    assert.match(formatted, /firstOperandName &&\n {2}\(\n/)
  })
})
