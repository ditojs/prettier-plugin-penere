import { util } from 'prettier'
import { shouldFlatten as shouldFlattenOperators } from '../precedence.js'
import { isLiteral, isPreserved } from '../utils.js'
import { isAssignedValue, shouldWrapRightSide } from './assignment.js'
import { hasArgumentsBroken } from './call-expression.js'
import { isConditionStatement } from './condition.js'
import { hasOperandParentheses, isParenthesized } from './parentheses.js'
import { isTernaryBroken } from './ternary.js'

/*
Decides how each level of a binaryish expression prints, once and before it is
printed, see `operatorWrap` in the README. A level is a chain of operators of
one precedence: the node at its top and the left operands it flattens. Its
operands are the right ones of these nodes and the left one of the last.

  {
    // The facts from the source, see `collectLevel()`:
    isBrokenInSource,         // The source breaks between its operands.
    hasLevelBreakingInside,   // An operand level breaks in parentheses.
    hasOperandBreakingInside, // An operand breaks inside, also an object.
    hasNestedLevelBroken,     // A nested level without parentheses breaks.
    startingParentheses,      // See `getStartingParentheses()`.
    // The decision, see `decideLevel()`:
    isBroken,                 // Every operand prints on its own line.
    isHugging,                // It stays on the lines around operands that break.
    canHugBrokenLevels        // It can hug a level that breaks in parentheses.
  }

Every binaryish node maps to the level it is part of.
*/
const levels = new WeakMap()

const isBinaryish = node => (
  node?.type === 'BinaryExpression' ||
  node?.type === 'LogicalExpression' ||
  node?.type === 'NGPipeExpression'
)

// Flatten mixed `*` / `/` as well, like the printer.
const shouldFlatten = (parentOperator, operator) =>
  shouldFlattenOperators(parentOperator, operator, {
    flattenMixedMultiplication: true
  })

// Plans the levels of the expression at `path`, the top of a binaryish
// expression, and returns its own.
export function planLevels(path, options) {
  const { node } = path
  const level = collectLevel(node, options)
  const isCondition = isConditionTest(path, options)
  // Expressions that Penere wraps when they break only hug a level breaking in
  // parentheses if they start with it, and nothing in conditions, whose `(`
  // stays:
  const canHugBrokenLevels = (
    !isWrappedWhenBroken(path, options) ||
    !isCondition && !!level.startingParentheses
  )
  return decideLevel(level, node, options, {
    // The line break after `(` decides in conditions, see `conditionWrap`:
    hasOpeningParenthesis: isCondition,
    canHug: (
      canHugBrokenLevels ||
      !isCondition && !level.hasLevelBreakingInside
    ),
    canHugBrokenLevels
  })
}

// Returns the level the binaryish node is part of, planned with the expression.
export const getLevel = node => levels.get(node)

// Returns 'written' or 'added' for the parentheses of a broken first operand
// that take the place of the wrapping ones, as in `(` … `) / h`, and null if
// the expression doesn't start with one or breaks after it.
export const getStartingParentheses = node => getLevel(node).startingParentheses

// Collects the facts of the level at `top` from the source, after deciding
// the levels of its operands.
function collectLevel(top, options) {
  const nodes = []
  for (let node = top; isBinaryish(node); node = node.left) {
    nodes.push(node)
    // Left operands of the same precedence are part of the level, also in
    // parentheses, which the printer drops, like stock Prettier.
    if (
      !isBinaryish(node.left) ||
      !shouldFlatten(node.operator, node.left.operator)
    ) {
      break
    }
  }
  const last = nodes.at(-1)
  const operands = [
    { node: last, key: 'left' },
    ...nodes.map(node => ({ node, key: 'right' })).reverse()
  ].map(({ node, key }) => {
    const operand = node[key]
    const hasParentheses = (
      isBinaryish(operand) &&
      hasOperandParentheses(operand, node, key, options)
    )
    const operandLevel = isBinaryish(operand)
      ? decideLevel(collectLevel(operand, options), operand, options, {
          // For written parentheses, the line break after `(` decides, like
          // the `{` of objects:
          hasOpeningParenthesis: (
            hasParentheses &&
            isParenthesized(operand, options)
          ),
          canHug: true
        })
      : null
    return {
      node,
      key,
      isBrokenInParentheses: hasParentheses && operandLevel.isBroken,
      // A nested level without parentheses shares its lines with this one:
      isNestedLevelBroken: (
        !!operandLevel &&
        !hasParentheses &&
        operandLevel.isBroken
      ),
      levelBreaksInside: (
        !!operandLevel && (
          (hasParentheses && operandLevel.isBroken) ||
          (!operandLevel.isBroken && operandLevel.hasLevelBreakingInside)
        )
      ),
      breaksInside: operandLevel
        ? (hasParentheses && operandLevel.isBroken) || operandLevel.isHugging
        : isExpandedInSource(operand, options)
    }
  })
  const getOperand = node =>
    operands.find(
      operand => operand.node === node && operand.key === 'right'
    )
  // Breaks before a right operand in broken parentheses don't count, as its
  // `(` stays on the line of the operator: `a || (`.
  const isPairBroken = node => (
    shouldBreakBinaryish(node, options) &&
    !getOperand(node).isBrokenInParentheses
  )
  const hasPairBroken = nodes.some(isPairBroken)
  const hasNestedLevelBroken = operands.some(
    operand => operand.isNestedLevelBroken
  )
  const [first] = operands
  const isStarting = (
    !hasPairBroken &&
    first.isBrokenInParentheses &&
    !util.hasNewlineInRange(
      options.originalText,
      getLeftOperandEnd(last.left, options),
      options.locEnd(top)
    )
  )
  const level = {
    isBrokenInSource: hasPairBroken || hasNestedLevelBroken,
    hasNestedLevelBroken,
    hasLevelBreakingInside: operands.some(operand => operand.levelBreaksInside),
    hasOperandBreakingInside: operands.some(operand => operand.breaksInside),
    startingParentheses: isStarting
      ? isParenthesized(last.left, options)
        ? 'written'
        : 'added'
      : null
  }
  for (const node of nodes) {
    levels.set(node, level)
  }
  return level
}

// Decides how the level at `top` prints: after an opening parenthesis that
// decides, broken if the source breaks after it or a nested level without
// parentheses breaks, otherwise if the source breaks the level. An unbroken
// level hugs operands that break inside where it can, and breaks where not.
function decideLevel(
  level,
  top,
  options,
  { hasOpeningParenthesis, canHug, canHugBrokenLevels = canHug }
) {
  const isBroken = hasOpeningParenthesis
    ? hasBreakAfterParenthesis(top, options) || level.hasNestedLevelBroken
    : level.isBrokenInSource
  level.isBroken = isBroken || (!canHug && level.hasOperandBreakingInside)
  level.isHugging = !level.isBroken && level.hasOperandBreakingInside
  level.canHugBrokenLevels = canHugBrokenLevels
  return level
}

// Whether the source breaks the level the node is part of.
export const isBrokenInSource = node => getLevel(node).isBrokenInSource

// Whether the expression is the condition of an `if`, `while` or `do … while`
// statement, the breaks of which are handled by `conditionWrap`.
const isConditionTest = (path, options) => (
  path.key === 'test' &&
  isConditionStatement(path.parent) &&
  isPreserved(options, 'conditionWrap')
)

// Whether Penere wraps the expression in parentheses when it breaks: after
// `=`, `return`, `throw`, `yield` and `=>`, and in the `(` of conditions.
const isWrappedWhenBroken = (path, options) => {
  const { node, parent, key } = path
  return (
    ['ReturnStatement', 'ThrowStatement', 'YieldExpression'].includes(
      parent.type
    ) ||
    (key === 'test' && isConditionStatement(parent)) ||
    (key === 'body' && parent.type === 'ArrowFunctionExpression') ||
    (isAssignedValue(path) && shouldWrapRightSide(node, parent, options))
  )
}

const hasBreakAfterParenthesis = (node, options) => {
  const text = options.originalText
  const start = options.locStart(node)
  const opener = util.skipWhitespace(text, start - 1, { backwards: true })
  return util.hasNewlineInRange(text, opener, start)
}

// Whether the source breaks between the left and right operands, apart from
// before empty operands, which stay on the operator's line. Breaks inside the
// parentheses that Penere keeps around operands belong to them.
function shouldBreakBinaryish(node, options) {
  return (
    !isEmptyOperand(node.right) &&
    util.hasNewlineInRange(
      options.originalText,
      getLeftOperandEnd(node.left, options),
      getRightOperandStart(node, options)
    )
  )
}

// The start of a node's right operand, at its `(` if Penere keeps it.
function getRightOperandStart(node, options) {
  return hasKeptParentheses(node.right)
    ? util.getNextNonSpaceNonCommentCharacterIndex(
        options.originalText,
        getOperatorEnd(node, options)
      )
    : options.locStart(node.right)
}

// The end of a binaryish node's operator in the source.
function getOperatorEnd(node, options) {
  const text = options.originalText
  let operator = util.getNextNonSpaceNonCommentCharacterIndex(
    text,
    getLeftOperandEnd(node.left, options)
  )
  while (text[operator] === ')') {
    operator = util.getNextNonSpaceNonCommentCharacterIndex(text, operator + 1)
  }
  return operator + node.operator.length
}

// The end of a left operand, after its closing parentheses if Penere keeps
// them. Breaks before the parentheses that it drops count.
function getLeftOperandEnd(node, options) {
  const text = options.originalText
  let end = options.locEnd(node)
  if (hasKeptParentheses(node)) {
    let next = util.getNextNonSpaceNonCommentCharacterIndex(text, end)
    while (text[next] === ')') {
      end = next + 1
      next = util.getNextNonSpaceNonCommentCharacterIndex(text, end)
    }
  }
  return end
}

// Operands whose parentheses Penere keeps: binaryish ones, and conditionals,
// which need them.
export const hasKeptParentheses = node => (
  isBinaryish(node) ||
  node.type === 'ConditionalExpression'
)

// Whether an operand that isn't a level stays expanded: objects and arrays if
// the source breaks right after their opener, as Penere joins them otherwise,
// calls whose arguments break, conditionals that break, or if something inside
// them stays expanded, like a last argument that is hugged, and member chains
// that break before a member. Other operands break inside if they do in the
// source.
export function isExpandedInSource(node, options) {
  const text = options.originalText
  const isBrokenAfter = index =>
    util.hasNewlineInRange(
      text,
      index,
      util.getNextNonSpaceNonCommentCharacterIndex(text, index + 1)
    )
  const isExpanded = node => !!node && isExpandedInSource(node, options)
  // Only the outermost conditional of a chain breaks, see `printTernary()`, so
  // the ones it continues with only count by their parts:
  const isChainExpanded = node =>
    [node.test, node.consequent, node.alternate].some(child =>
      child !== node.test && child.type === 'ConditionalExpression'
        ? isChainExpanded(child)
        : isExpanded(child)
    )
  switch (node.type) {
    case 'ObjectExpression':
    case 'ArrayExpression':
      return (
        isBrokenAfter(options.locStart(node)) ||
        (node.properties ?? node.elements).some(isExpanded)
      )
    case 'Property':
    case 'ObjectProperty':
      return isExpanded(node.value)
    case 'SpreadElement':
      return isExpanded(node.argument)
    case 'CallExpression':
    case 'OptionalCallExpression':
    case 'NewExpression':
      return (
        hasArgumentsBroken(node, options) ||
        isExpanded(node.callee) ||
        node.arguments.some(isExpanded)
      )
    case 'ConditionalExpression':
      return isTernaryBroken(node, options) || isChainExpanded(node)
    case 'MemberExpression':
    case 'OptionalMemberExpression':
      return (
        isExpanded(node.object) ||
        util.hasNewlineInRange(
          text,
          options.locEnd(node.object),
          options.locStart(node.property)
        )
      )
    default:
      return util.hasNewlineInRange(
        text,
        options.locStart(node),
        options.locEnd(node)
      )
  }
}

// Empty operands, that are kept on the line of the operator.
export const isEmptyOperand = node => (
  (isLiteral(node) && node.value === '') ||
  (node.type === 'ObjectExpression' && node.properties.length === 0) ||
  (node.type === 'ArrayExpression' && node.elements.length === 0) || (
    node.type === 'TemplateLiteral' &&
    node.expressions.length === 0 &&
    node.quasis[0]?.value.raw === ''
  )
)
