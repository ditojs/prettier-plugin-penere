import { doc, util } from 'prettier'
import {
  hasLeadingOwnLineComment,
  isTypeCastComment,
  printComments,
  printLeadingComments
} from '../comments.js'
import { cleanDoc } from '../doc-utils.js'
import { isLiteral, isNonNullExpression } from '../utils.js'
import { shouldFlatten as shouldFlattenOperators } from '../precedence.js'
import {
  getLevel,
  hasKeptParentheses,
  isBrokenInSource,
  isEmptyOperand,
  isExpandedInSource,
  planLevels
} from './levels.js'
import { isParenthesized } from './parentheses.js'
import {
  markLine,
  markParenthesis,
  printHugging,
  printInParentheses
} from '../layout.js'

const {
  align,
  group,
  ifBreak,
  indent,
  indentIfBreak,
  join,
  line,
  softline
} = doc.builders

/*
Mirrors `printBinaryishExpression()` in prettier/src/language-js/print/
binaryish.js, with the Penere changes marked with `PENERE:`:

- Preserve breaks between the operands of binaryish expressions, and break
  all operands on the same level, as decided per level in `levels.js`.
- Break between parentheses of nested binaryish expressions that have them.
- Inline literals, empty objects and arrays, and member expressions on them.
- Flatten mixed `*` / `/`, leaving parentheses to the author.
*/

const isBinaryish = node => (
  node?.type === 'BinaryExpression' ||
  node?.type === 'LogicalExpression' ||
  node?.type === 'NGPipeExpression'
)

const isCallExpression = node => (
  node?.type === 'CallExpression' ||
  node?.type === 'OptionalCallExpression'
)

const isCallOrNewExpression = node => (
  isCallExpression(node) ||
  node?.type === 'NewExpression'
)

const isCallLikeExpression = node => (
  isCallOrNewExpression(node) ||
  node?.type === 'ImportExpression'
)

const isMemberExpression = node => (
  node?.type === 'MemberExpression' ||
  node?.type === 'OptionalMemberExpression'
)

const isReturnLike = node => (
  node?.type === 'ReturnStatement' ||
  node?.type === 'ThrowStatement' ||
  node?.type === 'YieldExpression'
)

// The TypeScript and Flow operators after an expression: `!`, `as`, `satisfies`.
const isPostfixTypeOperation = node => (
  isNonNullExpression(node) ||
  [
    'TSAsExpression',
    'TSSatisfiesExpression',
    'AsExpression',
    'AsConstExpression',
    'SatisfiesExpression'
  ].includes(node?.type)
)

const isJsxElement = node => (
  node?.type === 'JSXElement' ||
  node?.type === 'JSXFragment'
)

const isObjectProperty = node => (
  node?.type === 'ObjectProperty' ||
  (node?.type === 'Property' && !node.method && node.kind === 'init')
)

const isBooleanTypeCoercion = node => (
  node.type === 'CallExpression' &&
  !node.optional &&
  node.arguments.length === 1 &&
  node.callee.type === 'Identifier' &&
  node.callee.name === 'Boolean'
)

const hasComment = node => !!node?.comments?.length

// PENERE: Flatten mixed `*` / `/` as well.
const shouldFlatten = (parentOperator, operator) =>
  shouldFlattenOperators(parentOperator, operator, {
    flattenMixedMultiplication: true
  })

let uid = 0

/*
- `BinaryExpression`
- `LogicalExpression`
- `NGPipeExpression`(Angular)

`hasParentheses` tells whether the expression is wrapped in parentheses.

PENERE: Plans the level of the expression, see `levels.js`, and prints it. A
hugging level is printed broken as well, for when it overflows, see
`printHugging()`.
*/
export function printBinaryish(path, options, print, hasParentheses) {
  const { node, parent } = path
  moveCommentsIntoParentheses(node, options)
  const level = isBinaryish(parent)
    ? getLevel(node)
    : planLevels(path, options)
  const { comments } = node
  const printLevel = () =>
    level.isHugging
      ? printHugging(
          isBroken => {
            if (!isBroken) {
              return printBinaryishExpression(
                path,
                options,
                print,
                hasParentheses,
                level
              )
            }
            // Printing removes the comments that it moves into parentheses,
            // and Prettier prints the ones left around the doc: print the
            // broken form from the comments as they were, and leave them as
            // the hugging form did.
            const printedComments = node.comments
            node.comments = comments
            const printed = printBinaryishExpression(
              path,
              options,
              print,
              hasParentheses,
              { ...level, isBroken, isHugging: false }
            )
            node.comments = printedComments
            return printed
          },
          level,
          options
        )
      : printBinaryishExpression(path, options, print, hasParentheses, level)
  return isBinaryish(parent) && hasParentheses
    ? printInParentheses(printLevel)
    : printLevel()
}

function printBinaryishExpression(
  path,
  options,
  print,
  hasParentheses,
  level
) {
  const { node, parent, grandparent, key } = path
  const isInsideParenthesis = (
    key !== 'body' && (
      parent.type === 'IfStatement' ||
      parent.type === 'WhileStatement' ||
      parent.type === 'SwitchStatement' ||
      parent.type === 'DoWhileStatement' ||
      // PENERE: Respect breaks in assignments, variable declarations, returns,
      // yields and calls.
      parent.type === 'AssignmentExpression' ||
      parent.type === 'VariableDeclarator' ||
      parent.type === 'ReturnStatement' ||
      parent.type === 'YieldExpression' ||
      isCallExpression(parent)
    )
  )

  // PENERE: A level in parentheses breaks with them, as the next run breaks it
  // for a line break after `(`.
  const parts = printBinaryishExpressions(
    path,
    options,
    print,
    /* isNested */ false,
    isInsideParenthesis || (isBinaryish(parent) && hasParentheses),
    level
  )
  const { isHugging } = level

  if (isInsideParenthesis && !isCallExpression(parent)) {
    return parts
  }

  // Break between the parens in unaries or in a member or specific call
  // expression, i.e.
  //
  //   (
  //     a &&
  //     b &&
  //     c
  //   ).call()
  if (
    (key === 'callee' && isCallOrNewExpression(parent)) ||
    // `UnaryExpression` adds parentheses and indention when argument has comment
    (parent.type === 'UnaryExpression' && !hasComment(node)) ||
    (isMemberExpression(parent) && !parent.computed) ||
    // PENERE: Also break between the parens before `!`, `as` and `satisfies`.
    (key === 'expression' && isPostfixTypeOperation(parent)) ||
    (parent.type === 'ConditionalExpression' && key === 'test') ||
    // PENERE: Break between the parens of nested expressions that have them.
    // Penere adds none inside expressions, the nested levels line up.
    (isBinaryish(parent) && hasParentheses)
  ) {
    // PENERE: Add parens to tests of conditionals when going multiline.
    const addParentheses = (
      parent.type === 'ConditionalExpression' &&
      !hasParentheses
    )
    // PENERE: Keep comments after `(` inside the parentheses.
    const comments =
      (
        hasParentheses &&
        node.comments?.some(comment => comment.isInsideParentheses)
      )
        ? printLeadingComments(path, options)
        : ''
    if (comments) {
      node.comments = node.comments.filter(comment => !comment.leading)
    }
    if (isHugging && hasParentheses && isBinaryish(parent)) {
      // PENERE: Hug a level that stays around its broken operands: `(a && (`.
      return group([comments, ...parts])
    }
    const indented = [
      indent([printLevelLine(level, softline), comments, ...parts]),
      softline
    ]
    return group(
      addParentheses ? [ifBreak('('), ...indented, ifBreak(')')] : indented
    )
  }

  // Avoid indenting sub-expressions in some cases where the first sub-expression
  // is already indented accordingly. We should indent sub-expressions where the
  // first case isn't indented.
  const shouldNotIndent = (
    isReturnLike(parent) || (
      parent.type === 'JSXExpressionContainer' &&
      grandparent.type === 'JSXAttribute'
    ) ||
    (node.operator !== '|' && parent.type === 'JsExpressionRoot') || (
      node.type !== 'NGPipeExpression' && (
        (parent.type === 'NGRoot' && options.parser === '__ng_binding') || (
          parent.type === 'NGMicrosyntaxExpression' &&
          grandparent.type === 'NGMicrosyntax' &&
          grandparent.body.length === 1
        )
      )
    ) ||
    (node === parent.body && parent.type === 'ArrowFunctionExpression') ||
    (node !== parent.body && parent.type === 'ForStatement') ||
    // PENERE: Never indent binaryish expressions inside conditionals.
    parent.type === 'ConditionalExpression' ||
    parent.type === 'TemplateLiteral' ||
    (key === 'argument' && parent.type === 'UnaryExpression') ||
    (key === 'arguments' && isBooleanTypeCoercion(parent))
  )

  const shouldIndentIfInlining = (
    parent.type === 'AssignmentExpression' ||
    parent.type === 'VariableDeclarator' ||
    parent.type === 'ClassProperty' ||
    parent.type === 'PropertyDefinition' ||
    parent.type === 'TSAbstractPropertyDefinition' ||
    parent.type === 'ClassPrivateProperty' ||
    isObjectProperty(parent)
  )

  const samePrecedenceSubExpression = (
    isBinaryish(node.left) &&
    shouldFlatten(node.operator, node.left.operator)
  )

  const shouldInline = shouldInlineLogicalExpression(node, parent, options)
  if (
    shouldNotIndent ||
    (shouldInline && !samePrecedenceSubExpression) ||
    (!shouldInline && shouldIndentIfInlining)
  ) {
    return group(parts)
  }

  if (parts.length === 0) {
    return ''
  }

  // If the right part is a JSX node, we include it in a separate group to
  // prevent it breaking the whole chain, so we can print the expression like:
  //
  //   foo && bar && (
  //     <Foo>
  //       <Bar />
  //     </Foo>
  //   )
  const hasJsx = isJsxElement(node.right)

  const firstGroupIndex = parts.findIndex(
    part => (
      typeof part !== 'string' &&
      !Array.isArray(part) &&
      part.type === 'group'
    )
  )

  // Separate the leftmost expression, possibly with its leading comments.
  const headParts = parts.slice(
    0,
    firstGroupIndex === -1 ? 1 : firstGroupIndex + 1
  )

  const rest = parts.slice(headParts.length, hasJsx ? -1 : undefined)

  const groupId = Symbol('logicalChain-' + ++uid)

  const chain = group(
    // PENERE: Line up the operands of nested expressions and of the ones that
    // start their own line: arguments, elements, statements, computed keys.
    (
      isBinaryish(parent) ||
      isCallLikeExpression(parent) ||
      parent.type === 'ArrayExpression' ||
      parent.type === 'ExpressionStatement' ||
      (key === 'property' && isMemberExpression(parent) && parent.computed)
    )
      ? parts
      : [
          // Don't include the initial expression in the indentation level. The
          // first item is guaranteed to be the first left-most expression.
          ...headParts,
          indent(rest)
        ],
    { id: groupId }
  )

  if (!hasJsx) {
    return chain
  }

  const jsxPart = parts.at(-1)
  return group([chain, indentIfBreak(jsxPart, { groupId })])
}

// For binary expressions to be consistent, we need to group subsequent
// operators with the same precedence level under a single group. Otherwise they
// will be nested such that some of them break onto new lines but not all.
// Operators with the same precedence level should either all break or not.
// Because we group them by precedence level and the AST is structured based on
// precedence level, things are naturally broken up correctly, i.e. `&&` is
// broken before `+`.
function printBinaryishExpressions(
  path,
  options,
  print,
  isNested,
  isInsideParenthesis,
  level
) {
  const { node } = path

  const wrapParts = parts => {
    if (level.isBroken && parts.length > 0) {
      // Move the leading comments inside the parentheses. Trailing comments
      // stay after the expression.
      const printed = cleanDoc([printLeadingComments(path, options), ...parts])
      const printedParts = Array.isArray(printed)
        ? printed
        : printed.type === 'fill'
          ? printed.parts
          : [printed]
      node.comments = node.comments?.filter(comment => !comment.leading)
      return [group(printedParts, { shouldBreak: true })]
    }
    return parts
  }

  // Simply print the node normally.
  if (!isBinaryish(node)) {
    return wrapParts([group(print())])
  }

  /** @type{Doc[]} */
  let parts = []

  // We treat BinaryExpression and LogicalExpression nodes the same.

  // Put all operators with the same precedence level in the same group. The
  // reason we only need to do this with the `left` expression is because given
  // an expression like `1 + 2 - 3`, it is always parsed like `((1 + 2) - 3)`,
  // meaning the `left` side is where the rest of the expression will exist.
  // Binary expressions on the right side mean they have a difference precedence
  // level and should be treated as a separate group, so print them normally.
  // (This doesn't hold for the `**` operator, which is unique in that it is
  // right-associative.)
  if (shouldFlatten(node.operator, node.left.operator)) {
    // Flatten them out by recursively calling this function.
    parts = path.call(
      () =>
        printBinaryishExpressions(
          path,
          options,
          print,
          /* isNested */ true,
          isInsideParenthesis,
          level
        ),
      'left'
    )
  } else {
    // PENERE: Push the group itself, so the chain can find the leftmost operand.
    parts.push(...wrapParts([group(print('left'))]))
  }

  const shouldInline = (
    !level.isBroken &&
    shouldInlineLogicalExpression(node, path.parent, options)
  )
  const rightNodeToCheckComments =
    node.right.type === 'ChainExpression' ? node.right.expression : node.right
  const lineBeforeOperator = (
    (
      node.type === 'NGPipeExpression' ||
      node.operator === '|>' ||
      isVueFilterSequenceExpression(path, options)
    ) &&
    !hasLeadingOwnLineComment(
      options.originalText,
      rightNodeToCheckComments,
      options
    )
  )
  const hasTypeCastComment = !!rightNodeToCheckComments.comments?.some(
    comment => comment.leading && isTypeCastComment(comment, options)
  )
  const commentBeforeOperator = (
    !hasTypeCastComment &&
    hasLeadingOwnLineComment(
      options.originalText,
      rightNodeToCheckComments,
      options
    )
  )

  const operator = node.type === 'NGPipeExpression' ? '|' : node.operator
  const rightSuffix =
    node.type === 'NGPipeExpression' && node.arguments.length > 0
      ? group(
          indent([
            softline,
            ': ',
            join(
              [line, ': '],
              path.map(() => align(2, group(print())), 'arguments')
            )
          ])
        )
      : ''

  /** @type {Doc} */
  let right
  if (shouldInline) {
    const rightContent = print('right')
    right = [
      operator,
      hasLeadingOwnLineComment(
        options.originalText,
        rightNodeToCheckComments,
        options
      )
        ? indent([line, rightContent, rightSuffix])
        : [
            printInlinedOperand(node.right, rightContent, level, options),
            rightSuffix
          ]
    ]
  } else {
    // PENERE: Pipelines with `%` nest on the right: `a |> (b(%) |> c(%))`.
    // Print the ones that the source writes without parentheses as one chain.
    const isPipelineContinued = (
      operator === '|>' &&
      node.right.operator === '|>' &&
      !isParenthesized(node.right, options)
    )
    const rightContent = isPipelineContinued
      ? path.call(
          () =>
            printBinaryishExpressions(
              path,
              options,
              print,
              /* isNested */ true,
              isInsideParenthesis,
              level
            ),
          'right'
        )
      : print('right')
    if (options.experimentalOperatorPosition === 'start') {
      let comment = ''
      if (commentBeforeOperator) {
        if (Array.isArray(rightContent)) {
          comment = rightContent[0]
          rightContent.shift()
        } else if (rightContent?.type === 'label') {
          comment = rightContent.contents[0]
          rightContent.contents.shift()
        }
      }
      right = [line, comment, operator, ' ', rightContent, rightSuffix]
    } else if (
      !lineBeforeOperator && (
        isBreakingParenthesizedGroup(rightContent) ||
        isEmptyOperand(node.right)
      )
    ) {
      // PENERE: Keep the opening parenthesis of broken operands, and empty
      // operands on the line of the operator: `a && (`, `a ?? ''`.
      right = [operator, ' ', rightContent, rightSuffix]
    } else if (lineBeforeOperator || level.isHugging) {
      // PENERE: The operators of a hugging level stay on their line: `) / h`.
      right = [
        lineBeforeOperator ? line : '',
        operator,
        ' ',
        rightContent,
        rightSuffix
      ]
    } else {
      // PENERE: Move `(` up onto the line of the operator once it breaks for
      // width, as the next run would, see `printRoot()`:
      right = [
        operator,
        (
          hasKeptParentheses(node.right) &&
          Array.isArray(rightContent) &&
          rightContent[0] === '('
        )
          ? markParenthesis(rightContent, options)
          : [printLevelLine(level, line), rightContent],
        rightSuffix
      ]
    }
  }

  // If there's only a single binary expression, we want to create a group in
  // order to avoid having a small right part like -1 be on its own line.
  const { parent } = path
  // PENERE: Group by the breaks of the level, known once its left is printed.
  const shouldBreak = (
    level.isBroken ||
    !!node.left.comments?.some(
      comment => comment.trailing && !options.printer.isBlockComment(comment)
    )
  )
  const shouldGroup = (
    shouldBreak || (
      !(isInsideParenthesis && isBinaryish(node)) &&
      parent.type !== node.type &&
      node.left.type !== node.type &&
      node.right.type !== node.type
    )
  )
  if (shouldGroup) {
    right = group(right, { shouldBreak })
  }

  if (options.experimentalOperatorPosition === 'start') {
    parts.push(shouldInline || commentBeforeOperator ? ' ' : '', right)
  } else {
    parts.push(lineBeforeOperator ? '' : ' ', right)
  }

  // The root comments are already printed, but we need to manually print the
  // other ones since we don't call the normal print on BinaryExpression, only
  // for the left and right parts
  if (isNested && hasComment(node)) {
    const printed = cleanDoc(printComments(path, parts, options))
    if (printed.type === 'fill') {
      return printed.parts
    }
    return Array.isArray(printed) ? printed : [printed]
  }

  return parts
}

// Moves the node's leading comments that follow an opening parenthesis in the
// source to the operand on its left whose `(` they follow, and marks them to
// be printed inside it: `((\n  // Comment\n  a && b\n) || c)`.
function moveCommentsIntoParentheses(node, options) {
  const comments = node.comments?.filter(
    comment => comment.leading && !comment.isInsideParentheses
  )
  if (comments?.length) {
    const text = options.originalText
    let count = 0
    const skip = index =>
      util.skipWhitespace(text, index - 1, { backwards: true })
    for (
      let index = skip(options.locStart(comments[0]));
      text[index] === '(';
      index = skip(index)
    ) {
      count++
    }
    let target = node
    for (
      let i = 1;
      i < count &&
      isBinaryish(target.left) &&
      isParenthesized(target.left, options);
      i++
    ) {
      target = target.left
    }
    if (target !== node) {
      node.comments = node.comments.filter(
        comment => !comments.includes(comment)
      )
      target.comments = [...comments, ...(target.comments ?? [])]
    }
    if (count > 0) {
      for (const comment of comments) {
        comment.isInsideParentheses = true
      }
    }
  }
}

// Objects and arrays that the source doesn't expand start their own line when
// their level breaks, like other operands. Hugging levels keep them on the
// line of the operator.
function printInlinedOperand(node, content, level, options) {
  return (
    (node.type === 'ObjectExpression' || node.type === 'ArrayExpression') &&
    !isEmptyOperand(node) &&
    !level.isHugging &&
    !isExpandedInSource(node, options)
  )
    ? [printLevelLine(level, line), content]
    : [' ', content]
}

// The lines of a level that isn't broken only break for width, which the
// hugging levels around it may not take, see `markLine()`.
const printLevelLine = (level, lineDoc) =>
  level.isBroken ? lineDoc : markLine(lineDoc)

// Whether the doc is a group that breaks between parentheses, as printed above.
// This asks the doc and not the plan, as the parentheses also break for what
// breaks in other constructs inside them, e.g. the arguments of a call:
// `group([ifBreak("("), indent([softline, ...]), softline, ifBreak(")")])`, or
// `["(", group([indent([softline, ...]), softline]), ")"]`.
function isBreakingParenthesizedGroup(printedDoc) {
  const parenthesized = (
    Array.isArray(printedDoc) &&
    printedDoc.length === 3 &&
    printedDoc[0] === '(' &&
    printedDoc[2] === ')'
  )
  const content = parenthesized ? printedDoc[1] : printedDoc
  // Look through the label of a hugging level, see `printHugging()`:
  const groupDoc = content?.label?.breakMarker ? content.contents : content
  const contents = groupDoc?.type === 'group' ? groupDoc.contents : null
  const [first] = Array.isArray(contents) ? contents : []
  return (
    (
      parenthesized
        ? first?.type === 'indent' || first?.type === 'indent-if-break'
        : first?.type === 'if-break' && first.breakContents === '('
    ) &&
    doc.utils.willBreak(groupDoc)
  )
}

export function shouldInlineLogicalExpression(node, parent, options) {
  if (
    node.type !== 'LogicalExpression' &&
    // PENERE: Inline binary expressions too, except in conditionals.
    !(
      node.type === 'BinaryExpression' &&
      parent?.type !== 'ConditionalExpression'
    )
  ) {
    return false
  }

  // PENERE: Don't inline what breaks in the source.
  if (isBrokenInSource(node)) {
    return false
  }

  const { right } = node
  return (
    // PENERE: Inline literals, and also empty objects and arrays.
    isLiteral(right) ||
    right.type === 'ObjectExpression' ||
    right.type === 'ArrayExpression' || ( // PENERE: Inline member expressions on object and array literals.
      right.type === 'MemberExpression' &&
      right.property.type === 'Identifier' &&
      ['ObjectExpression', 'ArrayExpression'].includes(right.object.type)
    ) ||
    isJsxElement(right)
  )
}

const isBitwiseOrExpression = node => (
  node.type === 'BinaryExpression' &&
  node.operator === '|'
)

function isVueFilterSequenceExpression(path, options) {
  return (
    (
      options.parser === '__vue_expression' ||
      options.parser === '__vue_ts_expression'
    ) &&
    isBitwiseOrExpression(path.node) &&
    !path.hasAncestor(
      node => !isBitwiseOrExpression(node) && node.type !== 'JsExpressionRoot'
    )
  )
}
