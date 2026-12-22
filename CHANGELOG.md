# Changelog

The changes of each release of Penere.

## 0.9.0 (2026-12-22)

### Behaviour changes

- Penere supports Prettier 3.10, next to 3.9.
- `operatorWrap` wraps broken expressions after `yield` in parentheses, like after `return`, and like Prettier 3.10 does.
- `a < b > c` prints as `(a < b) > c`, like Prettier 3.10 does.

### Fixes

- `(a < b) > (c)` keeps its parentheses, which TypeScript reads as the call `a<b>(c)` without them.
- `a!` in Flow, which Prettier 3.10 supports, prints like in TypeScript: `operatorWrap` breaks between the parentheses before it, and `memberChainWrap` keeps chains after it expanded.

## 0.8.0 (2026-12-22)

### Behaviour changes

- `operatorWrap` breaks a level that keeps its operators on the lines around a broken operand once a line in that operand breaks for width, as the next run would.
- `argumentWrap` and `parameterWrap` put every argument or parameter on its own line once the first one doesn't share its line with the next one, e.g. because it breaks, as the next run would.

### Fixes

- `operatorWrap` breaks a level in parentheses together with them, so that `(` no longer breaks while the level inside stays on one line.
- `operatorWrap` counts the conditionals that a chain of conditionals continues with only by their parts, as only the outermost one breaks, so formatting twice no longer joins the level around the chain.

## 0.7.0 (2026-12-11)

### Behaviour changes

- `operatorWrap` starts objects and arrays on their own line when their level breaks, like other operands. Ones expanded in the source and ones in hugging levels stay on the line of the operator.

### Fixes

- `operatorWrap` keeps `(` on the line of its operator when the parenthesized operand breaks for width, as the next run would: `a && (`. A `(` after a line comment stays on its own line.

## 0.6.3 (2026-12-10)

### Fixes

- `operatorWrap` counts line breaks inside the parentheses of conditional operands as part of the conditional, like those of nested expressions, so formatting twice no longer breaks the level around them: `(` … `) - d`, `d - (` … `)`.
- A call that breaks before its first argument, also inside the argument's own parentheses as in `call((`, stays expanded as an operand, and its level stays on the lines around it.
- A conditional operand that spans lines without breaking before its consequent no longer keeps the operators of its level on their lines, so a level that is too long breaks between its operands instead of inside a nested one.

## 0.6.2 (2026-12-04)

### Fixes

- `operatorWrap` keeps a level's operators on the lines around operands that stay expanded, like objects, arrays and calls that break after their opener, so formatting twice no longer changes them. Such an operand also stays on the line of the operator before it, as written: `}) || …`.

## 0.6.1 (2026-11-26)

### Behaviour changes

- `operatorWrap` adds no parentheses inside expressions, which takes back the ones 0.6.0 added to nested expressions that mix other operators when they break. A nested expression that breaks lines up with the level around it, which then breaks too.

### Fixes

- The top level of `if`, `while` and `do … while` conditions breaks after a line break after `(`, so broken `&&` operands of a broken `||` line up there too.
- An expression after `=` whose nested level breaks is wrapped in parentheses, also when it ends in a literal like `+ 1`.

## 0.6.0 (2026-11-26)

### Behaviour changes

- `operatorWrap` lines up broken array elements, call arguments, statements and computed keys without parentheses or indentation, which takes back the parentheses around array elements from 0.5.2.
- Broken `&&` operands of a broken `||` line up with the others, relying on precedence, instead of getting parentheses. Nested expressions that mix other operators get parentheses when they break.
- Parentheses whose level doesn't break hug it, also when operands inside break: `(a && (` … `) && b)`.
- An unbroken level keeps its operators on the lines around operands that break in parentheses, anywhere in the chain: `) / h`, `2 + (` … `) + 1`.

### Fixes

- Formatting Penere's output again leaves it unchanged, also with comments after `(`, parentheses on the left like `(a + b) - c`, and `preserveParentheses: false`. Line breaks for width alone can still take a second run.
- Parentheses that `||` needs inside `&&` are kept when a comment follows `(` under the `typescript` parser.
- Trailing comments of broken expressions stay where they're written.

## 0.5.2 (2026-11-25)

### Behaviour changes

- `operatorWrap` wraps broken array elements in parentheses, like assignments, returns and arrow function bodies.

### Fixes

- The operator and operand after the `)` of a broken operand stay on its line unless the source breaks there, as in `(` … `) / h`, and the expression isn't wrapped in a second pair of parentheses.

## 0.5.1 (2026-11-25)

### Fixes

- The second operand of a broken logical or binary chain is indented like the others.
- Chains in parentheses before `!`, `as` and `satisfies` break between the parentheses, like before `.`, instead of hugging them.

## 0.5.0 (2026-11-04)

### Behaviour changes

- `argumentWrap` and `parameterWrap` keep the rows of arguments and parameters as written, like `arrayWrap` keeps the rows of elements. If the first row has only one argument or parameter, every one goes on its own line, as before.

## 0.4.0 (2026-10-05)

### Breaking changes

- Options are renamed after what they cover in code: `heritageWrap` to `extendsWrap`, `objectPatternWrap` to `objectDestructuringWrap`, `moduleSpecifierWrap` to `importExportWrap`, and `binaryExpressionWrap` to `operatorWrap`.

## 0.3.2 (2026-10-05)

### Fixes

- Only the line break after `(` decides whether parenthesized operands of binary and logical expressions break, so removing it brings them back onto one line, like objects.

## 0.3.1 (2026-10-05)

### Fixes

- Only the line break after `(` decides whether conditions of `if`, `while` and `do … while` break, so removing it brings them back onto one line, like objects.

## 0.3.0 (2026-10-05)

### Behaviour changes

- `conditionWrap` breaks conditions of `if`, `while` and `do … while` between their operands when the source breaks after `(`.
- `&&` operands of `||` are wrapped in parentheses when they break between their own operands.

## 0.2.0 (2026-10-05)

### New

- `conditionWrap` breaks after `if (` when the source does, instead of hugging `!(`.
- `heritageWrap` keeps line breaks before `extends` and between the extended types of interfaces.

### Fixes

- Line breaks after `?` and `:` before unions in conditional types are kept.
- JSON is left to stock Prettier, and unions in template literal types stay on one line.

## 0.1.0 (2026-10-05)

The first release, porting the mods of the Penere fork of Prettier to a plugin on stock Prettier 3.9, as `*Wrap` options, with `wrap: "collapse"` for stock Prettier's behaviour. New in the plugin are `moduleSpecifierWrap`, `jsxAttributeWrap` and `typeParameterWrap`, and member chains, function parameters and call arguments only respond to line breaks after their opener.
