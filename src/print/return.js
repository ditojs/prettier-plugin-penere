import { doc } from 'prettier'
import { isDocType, isPreserved } from '../utils.js'
import { getStartingParentheses } from './levels.js'

const { group, ifBreak, indent, softline } = doc.builders

const isBinaryish = node => (
  node?.type === 'BinaryExpression' ||
  node?.type === 'LogicalExpression'
)

/*
Adjusts the doc stock Prettier prints for the argument of `return`, `throw` and
`yield`, which wraps binaryish arguments as

  group([ifBreak("("), indent([softline, argument]), softline, ifBreak(")")])

or, with a leading comment, as `["(", indent([hardline, argument]), hardline, ")"]`,
leaving out the parentheses if the argument starts with parentheses of its own:

  return (
    a +
    b
  ) / h

A leading comment stays inside the parentheses only if Penere adds them, so the
ones written in the source keep the wrapping that stops it from ending the
statement. Prettier 3.9 doesn't wrap the argument of `yield`, so Penere does.
*/
export function printReturnLike(returnDoc, path, options) {
  const { argument } = path.node
  if (!isBinaryish(argument) || !isPreserved(options, 'operatorWrap')) {
    return returnDoc
  }
  const parentheses = getStartingParentheses(argument)
  const printArgument = argumentDoc => {
    const [open, indented] = [argumentDoc.contents ?? argumentDoc].flat()
    const isWrapped = (
      open === '(' ||
      isDocType(open, 'if-break') && open.breakContents === '('
    )
    const shouldWrap = open === '(' ? parentheses !== 'added' : !parentheses
    return shouldWrap === isWrapped
      ? argumentDoc
      : shouldWrap
        ? group([
            ifBreak('('),
            indent([softline, argumentDoc]),
            softline,
            ifBreak(')')
          ])
        : indented.contents.at(-1)
  }
  // The argument is the only array: `[keyword, [" ", argument], semicolon]`.
  return returnDoc.map(part =>
    Array.isArray(part) ? [part[0], printArgument(part[1])] : part
  )
}
