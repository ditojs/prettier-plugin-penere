# Move broken openers up after layout

## Intent

When a level breaks only for width, Prettier can put an operand on a line of
its own and then break inside it, or keep an object on the operator's line
while the rest of the level breaks:

```js
x = (                          a ||
  firstOperandName &&          b || {
  (                              key: value
    thirdOperandName ||        }
    fourthOperandName
  )
)
```

The next run reads these breaks as written and changes the code: `(` moves up
to `&& (`, the object moves to a line of its own. Fuzz at width 80: 47 of 88
unstable cases have the own-line `(` (group 1), about 26 an object or array
that breaks on the operator's line (group 3, and the "group 2" cases that turned
out to be objects).

The opener can't be placed while printing: whether `(`, `{` or `[` breaks is
decided after the line before it, and Prettier never looks past the next line
break. After layout it is a pure line join: the contents are already indented
relative to the opener's line.

## Goals

- The first run prints what the second run would, in one run:
  - `op (` and `op {` / `op [` where the operand breaks inside and its level
    can hug it,
  - the operand on a line of its own where it fits there, or where its level
    can't hug it.
- Code formatted before keeps its output: no diffs in Paper.js or dito.

## Non-goals

- Hugging levels that can't break for width, so that a nested level breaks
  instead (group 4, about 17 cases). Stays a documented limit.
- Parentheses that break around a level that stays on one line (what is left
  of group 2, a handful of cases).
- Keeping a written `||⏎(`: Jürg prefers `|| (`.

## Approaches

1. **Move openers up after layout** (chosen): one extra render of the finished
   doc to text, no second parse. Spike for `(`: group 1 from 47 to 5 cases
   (all 5 with a ternary inside, not yet marked), all tests passing, no diffs in
   dito, one blank-line bug in Paper.js' Markdown.
2. **Format twice:** settles all 88 cases, but doubles the cost and needs the
   same cursor, range and embedded-code care. Kept in reserve.
3. **Leave a written `||⏎(` as it is:** 45 cases left, no new machinery, but
   gives up `|| (`, rejected by Jürg.
4. **Always `op (`:** worse in every measure (64 unstable at width 80, 12 at
   width 1000, 45 changed files), rejected.
5. **Inline only empty objects:** fixes most of group 3 but rewraps written
   `&& {` after `=`, as the inline check also decides that layout (17 changed
   files), rejected.

## Design

- **The plan**, in `levels.js`: keep `canHug` on the level next to `isBroken`
  and `isHugging`, so the printer knows whether the level may stay on the lines
  around an operand that breaks.
- **Parentheses**, in `binaryish.js`: where a right operand in parentheses
  follows the operator's `line` (not in a hugging level, not after a line
  before the operator), print its `(` as a marker character of the same width.
  This covers binaryish operands and conditionals.
- **Objects and arrays**, in `binaryish.js`: a non-empty object or array that
  is inlined as today (`shouldInlineLogicalExpression()`) but isn't expanded in
  the source gets the operator's `line` before it instead of `' '`. If its
  level can hug, its `{` or `[` is printed as the marker, so it moves up when it
  breaks. If not, it simply starts its own line. Written expanded objects keep
  `' '`, and `shouldInlineLogicalExpression()` keeps deciding the layout after
  `=`.
- **Joining**, at the root of `print()` in `index.js`: render the root doc with
  `printDocToString()`. A marker alone on its line (only whitespace before it)
  follows an operator by construction, so join the opener onto the end of the
  line above with a space, unless that line ends in a comment. Turn every other
  marker back into its opener. Each opener has its own marker, or the marker
  carries which one it stands for.
- **Returning:** split the text into lines joined with `hardline`, so blank
  lines in embedded code (Markdown, Vue) carry no indentation.
- **Cursor:** if `printDocToString()` returns a cursor node, put the two
  `cursor` placeholders back at its position, shifted by the joins before it,
  so `formatWithCursor()` keeps working.
- **Marker characters:** private use characters, checked to measure one column
  in Prettier's `getStringWidth()`. If the source contains one, skip marking
  for that file, which only falls back to today's output.

## Checks

- Fixture cases that fail without the change, for babel and typescript:
  - `op (` after a width break, also with a ternary in the parentheses,
  - an object and an array after a width break, in a level that can hug and in
    one that can't (an `if (` condition, a wrapped `=>` body),
  - a written expanded `&& {` after `=`, unchanged.
- Stability test and fuzz at width 80: groups 1 and 3 down to 0, group 4
  unchanged; width 1000 stays at 0.
- `formatWithCursor()` on a file with a join before the cursor.
- A Markdown file with an embedded code block that has blank lines.
- No diffs against 0.6.3 in Paper.js and dito.

## Left to the builder

- Exact marker characters, and how to find the opener in an object's or
  array's printed doc.
- How `print()` detects that it is at the root (`!path.parent`) for each parser.
- Whether range formatting needs anything: Prettier formats a range as its own
  text, so it should pass through the same root.

## Not yet verified

The object and array part has not been spiked. The first step of the plan is
to spike it and confirm that groups 1 and 3 reach 0 with no diffs in Paper.js
and dito, before building it properly.

## Outcome

Building it changed three parts of the design:

- Only `(` moves up. A broken object or array on the next run starts its own
  line when its level breaks, so a joined `{` was unstable whenever the level
  had more than two operands. Objects and arrays not expanded in the source
  now start their own line like other operands, and `canHug` isn't needed.
- Instead of returning joined text, the root doc is printed again with the
  joined line breaks replaced by spaces. Text joins changed whitespace in
  template literals, and the doc keeps its cursor and literal lines, so the
  cursor and blank-line handling above isn't needed.
- A join doesn't force a group to break: a `(` alone on its line means its
  contents broke, and moving it up only leaves them less room.

Fuzz at width 80: 88 → 23 unstable cases, all in levels that keep their
operators around a broken operand (documented in the README). Width 1000
stays at 0, and Paper.js and dito have no diffs.
