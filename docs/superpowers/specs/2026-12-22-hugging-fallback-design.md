# Break hugging levels that overflow, after layout

## Intent

A hugging level keeps its operators on the lines around an operand that breaks
inside, so it has no line breaks of its own. When it gets too long, Prettier
breaks something inside it instead: a nested level without parentheses, or the
`(` of a level in parentheses:

```js
gamma / alpha / item.value && options.size && item.value /
beta + getWidth() + isReady + gamma / (
  …
),
```

The next run reads that break as written, and breaks the hugging level itself:
a nested level that breaks shares its lines with the level around it, and a
level that breaks in parentheses keeps a level after `=`, `return` or `=>` from
hugging. That is also what the first run should have printed.

Prettier can't decide this while printing, as it only measures up to the next
line break, and the first line of a hugging level ends inside its broken
operand. After layout, the overflow shows as a line break that only a width
break can cause.

Fuzz at width 80, with the fix below for parentheses around a single pair: 18
of 20 unstable cases are hugging levels, the other 2 call arguments. One of the
18 is a conditional chain, see below.

## Goals

- A hugging level that can't stay on its lines prints broken in the first run,
  as the next run would print it.
- Code formatted before keeps its output: no diffs in Paper.js or dito.
- At most about 10% more time.

## Non-goals

- Call arguments that break after a first argument that breaks inside, the
  other cause of second runs (2 cases at width 80, the 2 at width 1000). A
  separate, small fix.

## Approaches

1. **Fall back to the broken form after layout** (chosen): print each hugging
   level both ways, and let `printRoot()` swap in the broken form where a line
   inside the level broke for width, like it moves `(` up. Prototype, with the
   chain fix below: 18 → 0 hugging cases at width 80, width 1000 unchanged, no
   diffs in Paper.js and dito, 7% more time on dito.
2. **Keep the documented limit:** no new machinery, but the first run leaves
   what the second changes.
3. **Don't break inside hugging levels:** print their nested levels on one line
   and let them overflow. Stable and small, but lines past the print width.
4. **Format twice:** settles everything, but doubles the cost, and the printer
   can't call the async `format()`.

## Design

- **Both forms**, in `binaryish.js`: `printBinaryish()` plans the level and
  hands the printing to `printBinaryishExpression()`. A hugging level is printed
  twice through `printHugging()` in `layout.js`, once as planned and once with
  `{ ...level, isBroken: true, isHugging: false }`. Both go
  through `printBreakable()`, which returns `label({ breakMarker, broken }, hugging)`.
  Each pass starts from the node's comments as they were, as printing removes
  leading comments that it moves into parentheses.
- **Marked lines**, in `binaryish.js`: the lines of a level that isn't broken,
  which only break for width, get the markers of the hugging levels around
  them, as characters after the line, which only show at the start
  of a line when it breaks. These are the line before an
  operand, the line before an object or array, and the line after `(` of a
  level in parentheses. Lines of levels that are broken are planned and get
  none.
- **Scope**, in `layout.js`: the levels being printed keep a stack of hugging
  markers. Printing a level in parentheses pushes a boundary that only the
  markers of levels pass that can't hug a level breaking inside parentheses:
  ones after `=`, `return` and `=>` that don't start with parentheses, the same
  condition as `canHug` in `planLevels()`, which keeps it on the level once
  for both. Printing any other node, from `print()` in `index.js`, pushes a
  boundary that no marker passes: lines inside objects, calls or functions
  change nothing for the levels around them.
- **Fallback**, in `printRoot()`: lay out the doc, collect the hugging markers
  at the start of lines, and replace those labels by their broken form. Repeat
  until no line starts with one, as a broken level can make the level around it
  overflow. A level counts once: the nodes inside it keep its marker after it
  broke, and the broken form of a level replaces the hugging forms in it that
  broke already. Then move `(` up as today, and remove all markers.
- **Parentheses:** `print()` puts `(` and `)` around the label of a hugging
  level, as `wrap()` would put them inside its hugging form only, and
  `isBreakingParenthesizedGroup()` looks through the label.
- **Marker characters:** private use characters for `(`, as today, which take
  its place, and three of the C1 control characters U+0080 to U+009F for each
  hugging level, which take no width in Prettier's layout and so change no
  line. A source with any of them skips both.

## Parentheses around a single pair

Lands first, in its own commit: a level in parentheses breaks with them, so
that `(` can't break while `a - b` stays on one line, which the next run breaks
(2 cases). `printBinaryishExpressions()` treats such a level like one inside
the parentheses of `if (` and `return (`, and adds no group of its own. Fixture:
`brokenPair`.

## Conditional chains

Also lands first, in its own commit: only the outermost conditional of a chain
breaks (`printTernary()`), so `isExpandedInSource()` counts the conditionals it
continues with, as consequent or alternate, only by their parts, not by their
own line breaks. Otherwise `a ? b : c ⏎ ? d : e` makes its level hug, and the
next run, which reads it on one line, doesn't (1 case).

## Checks

- Fixture cases that fail without the change, for babel and typescript: a
  nested level that overflows a hugging level, a level in parentheses that
  overflows one after `=`, and an object in an overflowing hugging level.
- The existing comment fixtures, which the prototype first broke.
- Fuzz at width 80: hugging cases 18 → 0, width 1000 unchanged, no output
  that fails to parse.
- No diffs in Paper.js and dito, and the time on dito.

## Left to the builder

- How the marker stack, `printHugging()` and the boundaries are named and
  split between `layout.js` and `binaryish.js`.
