import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import * as prettier from 'prettier'
import penere from '../src/index.js'

// Random expressions with random line breaks and parentheses, also inside
// calls, arrays, objects and conditionals as operands, in the contexts
// that `operatorWrap` treats differently. Penere has to print each one so that
// formatting it again changes nothing, and without changing what it means.
// Line breaks for width aren't covered: a level that keeps its operators on
// the lines around a broken operand can take a second run to settle when it
// gets too long.

const names = [
  'alpha',
  'beta',
  'gamma',
  'isReady',
  'hasValue',
  'count',
  'item.value',
  'getWidth()',
  'options.size'
]
const operators = ['&&', '||', '+', '*', '/', '-', '===', '??']
const contexts = [
  expression => `function f() {\n  return ${expression}\n}\n`,
  expression => `function* f() {\n  yield ${expression}\n}\n`,
  expression => `const value = ${expression}\n`,
  expression => `const list = [\n  first,\n  ${expression},\n  last\n]\n`,
  expression => `call(first, ${expression})\n`,
  expression => `${expression}\n`,
  expression => `const f = x => ${expression}\n`,
  expression => `if (${expression}) {\n  run()\n}\n`
]

function createRandom(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
}

function createExpression(random, depth) {
  const pick = list => list[Math.floor(random() * list.length)]
  const space = () =>
    random() < 0.35
      ? '\n' + '  '.repeat(Math.floor(random() * 4))
      : ' '
  const kind = random()
  if (depth === 0 || kind < 0.2) {
    return pick(names)
  }
  if (kind < 0.4) {
    // A call, array or object, expanded if there's a line break after its
    // opener:
    const separator = random() < 0.4 ? '\n' : ''
    const items = Array.from(
      { length: 1 + Math.floor(random() * 3) },
      (_, index) => (
        (kind < 0.33 ? '' : `key${index}: `) +
        createExpression(random, depth - 1)
      )
    )
    const [open, close] =
      kind < 0.27
        ? ['call(', ')']
        : kind < 0.33
          ? ['[', ']']
          : ['{ ', ' }']
    return `${open}${separator}${items.join(',' + (separator || ' '))}${
      separator
    }${close}`
  }
  if (kind < 0.5) {
    const [test, consequent, alternate] = Array.from(
      { length: 3 },
      () => createExpression(random, depth - 1)
    )
    const expression = [test, '?', consequent, ':', alternate].reduce(
      (expression, part) => expression + space() + part
    )
    return random() < 0.5 ? `(${space()}${expression}${space()})` : expression
  }
  const operator = pick(operators)
  const operands = Array.from(
    { length: 2 + Math.floor(random() * 3) },
    () => createExpression(random, depth - 1)
  )
  const expression = operands.join(space() + operator + space())
  return random() < 0.35 ? `(${space()}${expression}${space()})` : expression
}

const variants = {
  'babel': { parser: 'babel' },
  'typescript': { parser: 'typescript' },
  'preserveParentheses: false': { parser: 'babel', preserveParentheses: false },
  'clarifyMixedOperators: true': {
    parser: 'babel',
    clarifyMixedOperators: true
  }
}

describe('random expressions', () => {
  for (const [name, variant] of Object.entries(variants)) {
    const options = {
      ...variant,
      semi: false,
      singleQuote: true,
      printWidth: 1000,
      plugins: [penere]
    }
    // Stock Prettier on one line, to compare what the code means:
    const stockOptions = {
      parser: options.parser,
      objectWrap: 'collapse',
      printWidth: Infinity
    }
    test(name, async () => {
      const random = createRandom(1)
      for (let i = 0; i < 300; i++) {
        const context = contexts[Math.floor(random() * contexts.length)]
        const input = context(createExpression(random, 3))
        // Mixing `??` with `&&` or `||` without parentheses doesn't parse:
        const output = await prettier.format(input, options).catch(() => null)
        if (output) {
          assert.equal(await prettier.format(output, options), output, input)
          assert.equal(
            await prettier.format(output, stockOptions),
            await prettier.format(input, stockOptions),
            input
          )
        }
      }
    })
  }
})
