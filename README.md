# Penere

A [Prettier](https://prettier.io) plugin that makes it less opinionated and a
bit more expressive, by respecting your line breaks.

Penere lets you decide how code is laid out, by where you put the first line
break, and formats everything else the way Prettier does.

Try it in the [playground](https://ditojs.github.io/prettier-plugin-penere/),
side by side with stock Prettier.

```js
// Written on one line, stays on one line (if it fits):
const sizes = [1, 2, 3]

// Broken after the opener, stays expanded:
const sizes = [
  1, 2, 3
]
```

## The idea

Prettier already does this for object literals with
[`objectWrap: "preserve"`](https://prettier.io/docs/options#object-wrap): if
there is a line break between `{` and the first property, the object stays
expanded. Penere applies the same rule everywhere else:

- **Break after the opener** (`[`, `(`, `{`, `<`, `${`, before the first `.` of
  a chain, …) and the construct stays expanded.
- **Join it back onto one line** and Prettier collapses it again, if it fits.

Everything you don't express this way is formatted by stock Prettier. Each rule
is an option, and `wrap: "collapse"` turns them all off, giving you exactly
stock Prettier.

## Usage

Install Prettier and the plugin:

```sh
npm install --save-dev prettier prettier-plugin-penere
```

Add the plugin to your [Prettier configuration](https://prettier.io/docs/configuration):

```js
// prettier.config.js
export default {
  plugins: ['prettier-plugin-penere']
}
```

That's all: Prettier now formats JavaScript, TypeScript, Flow and JSX with
Penere, wherever it runs, in [editors](https://prettier.io/docs/editors), on
the [command line](https://prettier.io/docs/cli), in
[pre-commit hooks](https://prettier.io/docs/precommit), or through
[eslint-plugin-prettier](https://github.com/prettier/eslint-plugin-prettier).
All options default to Penere's behavior, and can be set next to Prettier's own
options:

```js
// prettier.config.js
export default {
  plugins: ['prettier-plugin-penere'],
  semi: false,
  singleQuote: true,
  arrowParens: 'avoid',
  trailingComma: 'none',
  // Penere options:
  argumentWrap: 'collapse',
  clarifyMixedOperators: true
}
```

On the command line, without a configuration file:

```sh
npx prettier --plugin prettier-plugin-penere --write .
```

And through Prettier's API:

```js
import * as prettier from 'prettier'
import penere from 'prettier-plugin-penere'

const formatted = await prettier.format(code, {
  parser: 'babel',
  plugins: [penere]
})
```

## Options

`wrap` sets all `*Wrap` options at once, and each of them can be set on its own
to override it. They take `"preserve"` (Penere) or `"collapse"` (stock
Prettier), like Prettier's own `objectWrap`.

| Option                    | Default      | Covers                                                  |
| ------------------------- | ------------ | ------------------------------------------------------- |
| `wrap`                    | `"preserve"` | All `*Wrap` options that aren't set, and the ones below |
| `arrayWrap`               | `wrap`       | Arrays, array destructuring and tuples                  |
| `parameterWrap`           | `wrap`       | Function parameters                                     |
| `argumentWrap`            | `wrap`       | Call arguments                                          |
| `conditionWrap`           | `wrap`       | Conditions of `if`, `while` and `do … while`            |
| `memberChainWrap`         | `wrap`       | Member chains                                           |
| `objectDestructuringWrap` | `wrap`       | Object destructuring                                    |
| `ternaryWrap`             | `wrap`       | Conditional expressions and types                       |
| `templateLiteralWrap`     | `wrap`       | Template literal interpolations                         |
| `operatorWrap`            | `wrap`       | Binary and logical operators, and assignments of them   |
| `importExportWrap`        | `wrap`       | Named imports and exports                               |
| `jsxAttributeWrap`        | `wrap`       | JSX attributes                                          |
| `typeParameterWrap`       | `wrap`       | Type parameters and arguments                           |
| `extendsWrap`             | `wrap`       | `extends` clauses of interfaces                         |
| `unionTypeWrap`           | `wrap`       | Union types                                             |
| `mappedTypeWrap`          | `wrap`       | Keys of mapped types                                    |

The other options are not about line breaks. When they aren't set, they follow
`wrap` too: Penere's value with `"preserve"`, stock Prettier's with
`"collapse"`.

| Option                   | `"preserve"` | `"collapse"` | Covers                                                    |
| ------------------------ | ------------ | ------------ | --------------------------------------------------------- |
| `hugLastParameter`       | `true`       | `false`      | Hug the last parameter if it's the only destructured one  |
| `conciseStringArrays`    | `true`       | `false`      | Fill arrays of strings like arrays of numbers             |
| `breakComplexArrayItems` | `false`      | `true`       | Always break arrays of objects or arrays                  |
| `clarifyMixedOperators`  | `false`      | `true`       | Add parentheses to mixed operators for readability        |
| `preserveParentheses`    | `true`       | `false`      | Keep redundant parentheses from the source                |

Object literals are left to Prettier's own `objectWrap`, which already defaults
to `"preserve"`.

The examples below show the input, and the output with each value of the
option.

### `arrayWrap`

Break if the source breaks after `[`, and keep the rows of elements as written,
e.g. to group them. If the first row has only one element, every element goes
on its own line.

```js
// Input
const sizes = [
  1, 2, 3
]
const list = [
  1,
  2, 3
]

// arrayWrap: "preserve"
const sizes = [
  1, 2, 3
]
const list = [
  1,
  2,
  3
]

// arrayWrap: "collapse"
const sizes = [1, 2, 3]
const list = [1, 2, 3]
```

### `parameterWrap`

Break if the source breaks after `(`, and keep the rows of parameters as
written, like the elements of arrays. If the first row has only one parameter,
every parameter goes on its own line.

```js
// Input
function request(
  url, method) {}
function intersect(
  p1, v1,
  p2, v2, isInfinite) {}
function respond(
  status,
  body, headers) {}

// parameterWrap: "preserve"
function request(
  url, method
) {}
function intersect(
  p1, v1,
  p2, v2, isInfinite
) {}
function respond(
  status,
  body,
  headers
) {}

// parameterWrap: "collapse"
function request(url, method) {}
function intersect(p1, v1, p2, v2, isInfinite) {}
function respond(status, body, headers) {}
```

### `argumentWrap`

Break if the source breaks after `(`, and keep the rows of arguments as
written, like the elements of arrays. If the first row has only one argument,
every argument goes on its own line.

```js
// Input
test(
  foo(), bar())
intersect(
  p1, v1,
  p2, v2, true)
test(
  foo(),
  bar(), baz())

// argumentWrap: "preserve"
test(
  foo(), bar()
)
intersect(
  p1, v1,
  p2, v2, true
)
test(
  foo(),
  bar(),
  baz()
)

// argumentWrap: "collapse"
test(foo(), bar())
intersect(p1, v1, p2, v2, true)
test(foo(), bar(), baz())
```

### `conditionWrap`

Break the condition of `if`, `while` and `do … while` statements if the source
breaks after `(`. Binary and logical conditions then break between their
operands, while nested groups only break if their source does. Like the `{` of
objects, only the line break after `(` counts: to bring a condition back onto
one line, remove that one.

```js
// Input
if (
  data && !isEmptySchema(schema)) {
}

// conditionWrap: "preserve"
if (
  data &&
  !isEmptySchema(schema)
) {
}

// conditionWrap: "collapse"
if (data && !isEmptySchema(schema)) {
}
```

Since Prettier 3.7, negated conditions are hugged by `if (`. With Penere, that's
up to you: written as `if (!(`, they stay hugged, and with a break after `if (`,
they stay broken.

```js
// Input, and conditionWrap: "preserve"
if (
  !(
    wildcard ||
    property && ['object', 'array'].includes(property.type)
  )
) {
}

// conditionWrap: "collapse"
if (!(
  wildcard ||
  property && ['object', 'array'].includes(property.type)
)) {
}
```

### `memberChainWrap`

Expand the chain if the source breaks before a member, up to the first call.

```js
// Input
object
  .foo().bar()
expect(value)
  .toBe(true)

// memberChainWrap: "preserve"
object
  .foo()
  .bar()
expect(value)
  .toBe(true)

// memberChainWrap: "collapse"
object.foo().bar()
expect(value).toBe(true)
```

### `objectDestructuringWrap`

Object destructuring follows `objectWrap` like object literals do, and
destructured parameters keep their own group, so that breaking the parameters
doesn't expand them.

```js
// Input
const {
  a, b } = object

// objectDestructuringWrap: "preserve"
const {
  a,
  b
} = object

// objectDestructuringWrap: "collapse"
const { a, b } = object
```

### `ternaryWrap`

Break the conditional if the source breaks before the consequent.

```js
// Input
const value = condition
  ? a : b

// ternaryWrap: "preserve"
const value = condition
  ? a
  : b

// ternaryWrap: "collapse"
const value = condition ? a : b
```

### `templateLiteralWrap`

Interpolations may break at their `${` and `}` boundaries instead of inside the
expression, and stay broken if the source breaks after `${`.

```js
// Input
const message = `${
  pico.gray('<--')
} ${pico.bold(ctx.method)}`

// templateLiteralWrap: "preserve"
const message = `${
  pico.gray('<--')
} ${pico.bold(ctx.method)}`

// templateLiteralWrap: "collapse"
const message = `${pico.gray('<--')} ${pico.bold(ctx.method)}`
```

### `operatorWrap`

A chain of operators of one precedence is a level. If the source breaks
between any two of its operands, the level breaks: every operand starts a line,
with the operator at the end of the line before. Line breaks right inside
parentheses belong to the operand in them, not to the level around it. A level
that doesn't break stays on one line if it fits.

- After `return`, `throw`, `yield`, `=` and `=>`, and in conditions, a broken
  expression is wrapped in parentheses. One that only breaks inside the
  parentheses of its first operand isn't: `x = (` … `) / h`.
- A level that doesn't break keeps its operators on the lines around operands
  that break inside, as in `a && (`, `a || {` and `) / h`, however long these
  lines get. If one gets too long, a level nested in it breaks instead, and so
  does the level around it.
- Parentheses break after `(` only when the level inside them breaks, and hug
  it otherwise. For the ones you write, the line break after `(` decides, like
  the `{` of objects: to bring the level back onto one line, remove that one.
- Inside expressions, Penere adds no parentheses: there are only the ones you
  write, see `preserveParentheses`, and the ones precedence requires. A nested
  expression that breaks lines up with the level around it, which then breaks
  too, relying on precedence.
- Expressions that start their own line, such as array elements, call
  arguments and statements, line up their operands without indentation or
  parentheses: the operator at the end of a line shows that the expression
  continues.

Literals, empty objects and arrays stay on the line of their operator.

```js
// Input
function isEmpty(arg) {
  return arg == null ||
    isArrayLike(arg) && arg.length === 0 || isObject(arg) && Object.keys(arg).length === 0
}
const isValid = value => value != null &&
  value !== ''

// operatorWrap: "preserve"
function isEmpty(arg) {
  return (
    arg == null ||
    isArrayLike(arg) && arg.length === 0 ||
    isObject(arg) && Object.keys(arg).length === 0
  )
}
const isValid = value => (
  value != null &&
  value !== ''
)

// operatorWrap: "collapse"
function isEmpty(arg) {
  return (
    arg == null ||
    isArrayLike(arg) && arg.length === 0 ||
    isObject(arg) && Object.keys(arg).length === 0
  )
}
const isValid = value => value != null && value !== ''
```

For example, a broken `&&` operand of a broken `||` lines up with the other
operands, like `!this.providesData` below, and so does a broken `*` in a `<=`:

```js
// operatorWrap: "preserve"
function isPlainObject(arg) {
  const ctor = arg?.constructor
  return (
    !!arg && (
      ctor && (
        ctor === Object ||
        ctor.name === 'Object'
      ) ||
      !ctor && !isModule(arg)
    )
  )
}

const isSameShape = (
  isPlainObject(before) && isPlainObject(after) || (
    isArray(before) &&
    isArray(after)
  )
)

const isEditable = (
  !this.providesData &&
  !this.linksToView ||
  form && (
    form.isTransient ||
    form.isCreating
  )
)

throw new RelationError(
  'Unable to create through join for ' +
  `composite keys from '${this}' to '${toRef}'`
)

const isCollinear = (
  Math.abs(x1 * y2 - y1 * x2) <=
  Math.sqrt((x1 * x1 + y1 * y1) * (x2 * x2 + y2 * y2)) *
  TRIGONOMETRIC_EPSILON
)

const d1 = (
  6 * (t - 1) * t * (v1 - v2) +
  (3 * t - 2) * t * m2
) / h
```

### `importExportWrap`

Break named imports and exports if the source breaks after `{`.

```js
// Input
import {
  a, b } from 'x'

// importExportWrap: "preserve"
import {
  a,
  b
} from 'x'

// importExportWrap: "collapse"
import { a, b } from 'x'
```

### `jsxAttributeWrap`

Break the attributes if the source breaks before the first one.

```jsx
// Input
const el = <Foo
  a="1" b="2" />

// jsxAttributeWrap: "preserve"
const el = (
  <Foo
    a="1"
    b="2"
  />
)

// jsxAttributeWrap: "collapse"
const el = <Foo a="1" b="2" />
```

### `typeParameterWrap`

Break type parameters and arguments if the source breaks after `<`.

```ts
// Input
type Pair<
  A, B> = [A, B]

// typeParameterWrap: "preserve"
type Pair<
  A,
  B
> = [A, B]

// typeParameterWrap: "collapse"
type Pair<A, B> = [A, B]
```

### `extendsWrap`

Keep a line break before the `extends` of interfaces, and put each extended
type on its own line if the source breaks between them.

```ts
// Input, and extendsWrap: "preserve"
interface InputSchema<$Item>
  extends BaseSchema<$Item>,
    SchemaTextMixin<$Item> {}

// extendsWrap: "collapse"
interface InputSchema<$Item>
  extends BaseSchema<$Item>, SchemaTextMixin<$Item> {}
```

### `unionTypeWrap`

Break unions that span multiple lines in the source, including a line break
before a leading `|`, which is also kept after the `?` and `:` of conditional
types.

```ts
// Input
type Method =
  | 'get' | 'post'

// unionTypeWrap: "preserve"
type Method =
  | 'get'
  | 'post'

// unionTypeWrap: "collapse"
type Method = 'get' | 'post'
```

### `mappedTypeWrap`

Only break after the `[` of a mapped type key if the source does, and hug the
brackets otherwise.

```ts
// Input, and mappedTypeWrap: "preserve"
type Hooks = {
  [key in `${'before' | 'after'}:${
    | 'find'
    | 'insert'
  }`]?: Hook
}

// mappedTypeWrap: "collapse"
type Hooks = {
  [
    key in `${'before' | 'after'}:${
      | 'find'
      | 'insert'
    }`
  ]?: Hook
}
```

### `hugLastParameter`

Hug the last parameter if it is an object or array pattern and no other
parameter is, like Prettier hugs the last argument of a call.

```js
// Input
async function request(api, { url, method, params, query, headers, data, timeout }) {}

// hugLastParameter: true
async function request(api, {
  url,
  method,
  params,
  query,
  headers,
  data,
  timeout
}) {}

// hugLastParameter: false
async function request(
  api,
  { url, method, params, query, headers, data, timeout }
) {}
```

### `conciseStringArrays`

Fill arrays of strings as many per line as fit, like Prettier does for arrays
of numbers.

```js
// conciseStringArrays: true
const keys = [
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven'
]

// conciseStringArrays: false
const keys = [
  'one',
  'two',
  'three',
  …
]
```

### `breakComplexArrayItems`

Prettier always breaks arrays with more than one element if all of them are
objects or arrays with more than one item. Penere leaves that to `arrayWrap`.

```js
// breakComplexArrayItems: false
const pairs = [{ a: 1, b: 2 }, { a: 3, b: 4 }]

// breakComplexArrayItems: true
const pairs = [
  { a: 1, b: 2 },
  { a: 3, b: 4 }
]
```

### `clarifyMixedOperators`

Prettier adds parentheses to mixed `&&` / `||`, mixed `*` / `/`, `%` within
`+` / `-`, and `??` within conditionals. Penere only keeps the ones you wrote.
Parentheses required by precedence or syntax, e.g. around `??` mixed with
`||`, are always kept. With `true`, Penere adds Prettier's parentheses, on one
line and when broken alike.

```js
// clarifyMixedOperators: false
const a = b && c || d

// clarifyMixedOperators: true
const a = (b && c) || d
```

### `preserveParentheses`

Keep parentheses around nested binary and logical expressions that you wrote,
even if they are redundant.

```js
// preserveParentheses: true
const a = (b * c) + d

// preserveParentheses: false
const a = b * c + d
```

## Compatibility

- **Prettier 3.9 and 3.10.** Penere adjusts the documents Prettier builds, so
  it depends on Prettier's internals, and each Prettier minor version needs a
  release of Penere that supports it. Penere has its own version number.
- **Languages:** JavaScript, TypeScript, Flow and JSX, with the `babel`,
  `babel-flow`, `babel-ts`, `flow`, `typescript`, `acorn`, `espree` and
  `meriyah` parsers. JavaScript embedded in other languages, like Vue or
  Markdown, goes through the same parsers, and is formatted by Penere too.
  JSON is left to stock Prettier.
- **Pug:** expressions in templates are formatted by Penere with
  [`@prettier/plugin-pug`](https://github.com/prettier/plugin-pug) 3.6.0 or
  newer. Older versions format them with stock Prettier.
- `ternaryWrap` doesn't apply with `experimentalTernaries`.

## How it works

Prettier has no documented way for a plugin to change how a built-in language
is printed. Penere re-exports Prettier's JavaScript parsers under its own AST
format, so that Prettier uses Penere's printer, which wraps the built-in one.

For most rules, Penere lets Prettier print the node, and adjusts the result,
e.g. by breaking a group or swapping a layout. If the result doesn't have the
expected shape, it is left untouched, and you get stock Prettier's output.
Expressions with operators are printed by Penere itself, based on Prettier's
printer.

## Development

```sh
npm install
npm test
npm run playground       # Run the playground locally
```

- `tests/fixtures/<name>/input.*` and `output.*` hold the expected Penere
  output, tested with the `babel`, `typescript` and `flow` parsers, or only
  `typescript` for `.ts` files.
- The same fixtures are formatted with `wrap: "collapse"`, which must match
  stock Prettier exactly.
- The examples in this README are tested too, with the style they're written
  in.
- The source is formatted with Penere itself: `npm run format`.
- The playground in `playground/` is deployed to GitHub Pages on every push to
  `main`.

## Badge

Show the world you're using _Penere_ →
[![code style: penere](https://img.shields.io/badge/code_style-penere-ffaa00.svg?style=flat-square)](https://github.com/ditojs/penere)

```md
[![code style: penere](https://img.shields.io/badge/code_style-penere-ffaa00.svg?style=flat-square)](https://github.com/ditojs/penere)
```

## License

MIT. Penere includes code from [Prettier](https://github.com/prettier/prettier),
© James Long and contributors.
