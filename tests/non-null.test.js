import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import * as prettier from 'prettier'
import penere from '../src/index.js'

// The non-null assertions of TypeScript and Flow are nodes of different types,
// that Penere has to print the same.
const code = `const either = (
  first ||
  second
)!

first!
  .call(second)

const chain = getFirst()!
  .call(second)
`

const expected = `const either = (
  first ||
  second
)!

first!
  .call(second)

const chain =
  getFirst()!
    .call(second)
`

describe('non-null assertions', () => {
  for (const parser of ['typescript', 'flow']) {
    // Prettier 3.9 can't parse them in Flow:
    const skip = parser === 'flow' && prettier.version.startsWith('3.9.')
    test(parser, { skip }, async () => {
      const options = { parser, semi: false, plugins: [penere] }
      const output = await prettier.format(code, options)
      assert.equal(output, expected)
      assert.equal(await prettier.format(output, options), output)
    })
  }
})
