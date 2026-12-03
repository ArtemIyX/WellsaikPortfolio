import ts from 'typescript'

interface ResourceReference {
  value: string
  kind: string
  inline?: boolean
  module?: boolean
  documentRelative?: boolean
}

function cssValue(value: string) {
  return value.trim().replace(/\\([0-9a-f]{1,6})(?:\r\n|[\n\r\f\t ])?|\\(\r\n|[\s\S])/gi, (_, hex: string, escaped: string) => {
    if (!hex) return /^[\r\n\f]/.test(escaped) ? '' : escaped
    const code = Number.parseInt(hex, 16)
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd'
  })
}

export function cssResources(css: string): ResourceReference[] {
  const sources: ResourceReference[] = []
  const noComments = css.replace(/("(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*')|\/\*[\s\S]*?\*\//g, (_, quoted?: string) =>
    quoted ?? ' ',
  )
  const token = /(@import\s+)?\burl\(\s*(?:"((?:[^"\\]|\\[\s\S])*)"|'((?:[^'\\]|\\[\s\S])*)'|((?:[^)\\]|\\[\s\S])*))\s*\)|(@import\s+)(?:"((?:[^"\\]|\\[\s\S])*)"|'((?:[^'\\]|\\[\s\S])*)')|"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*'/gi
  for (const match of noComments.matchAll(token)) {
    const [, importUrl, single, double, unquoted, importString, importedSingle, importedDouble] = match
    const raw = single ?? double ?? unquoted ?? importedSingle ?? importedDouble
    if (raw !== undefined) {
      const imports = Boolean(importUrl || importString)
      sources.push({ value: cssValue(raw), kind: imports ? 'CSS import' : 'CSS URL', inline: !imports })
    }
  }
  return sources
}

function literalText(node: ts.Expression | undefined, depth = 0): string | undefined {
  if (!node || depth > 16) return
  if (ts.isStringLiteralLike(node)) return node.text
  if (ts.isParenthesizedExpression(node)) return literalText(node.expression, depth + 1)
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const left = literalText(node.left, depth + 1)
    const right = literalText(node.right, depth + 1)
    if (left !== undefined && right !== undefined) return left + right
  }
  if (ts.isTemplateExpression(node)) {
    let value = node.head.text
    for (const { expression, literal } of node.templateSpans) {
      const part = ts.isNumericLiteral(expression)
        ? String(Number(expression.text))
        : literalText(expression, depth + 1)
      if (part === undefined) return
      value += part + literal.text
    }
    return value
  }
}

function nameOf(node: ts.Expression) {
  if (ts.isIdentifier(node)) return node.text
  if (ts.isPropertyAccessExpression(node)) return node.name.text
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return node.argumentExpression.text
  }
}

function memberReceiver(node: ts.Expression) {
  if (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) return node.expression
}

const browserGlobals = new Set(['window', 'globalThis', 'self'])

function browserGlobal(node: ts.Expression, name: string) {
  if (nameOf(node) !== name) return false
  const receiver = memberReceiver(node)
  return receiver ? ts.isIdentifier(receiver) && browserGlobals.has(receiver.text) : ts.isIdentifier(node)
}

function isModuleUrl(node: ts.Expression | undefined, depth = 0): boolean {
  if (!node || depth > 16) return false
  if (ts.isParenthesizedExpression(node)) return isModuleUrl(node.expression, depth + 1)
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return (literalText(node.left) === '' && isModuleUrl(node.right, depth + 1)) ||
      (literalText(node.right) === '' && isModuleUrl(node.left, depth + 1))
  }
  return ts.isPropertyAccessExpression(node) && node.name.text === 'url' &&
    ts.isMetaProperty(node.expression) && node.expression.keywordToken === ts.SyntaxKind.ImportKeyword
}

function staticLocation(node: ts.Expression | undefined, depth = 0): { value: string; moduleBase?: boolean } | undefined {
  if (!node || depth > 16) return
  if (ts.isParenthesizedExpression(node)) return staticLocation(node.expression, depth + 1)
  const literal = literalText(node)
  if (literal !== undefined) return { value: literal }
  if (!ts.isNewExpression(node)) return
  if (browserGlobal(node.expression, 'Request')) return staticLocation(node.arguments?.[0], depth + 1)
  if (!browserGlobal(node.expression, 'URL')) return

  const [first, base] = node.arguments ?? []
  const value = literalText(first)
  if (value === undefined) return
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return { value }
  if (isModuleUrl(base)) return { value, moduleBase: true }

  const origin = literalText(base)
  if (origin === undefined) return
  try {
    return { value: new URL(value, origin).href }
  } catch {
    return undefined
  }
}

function enclosingFunction(node: ts.Node | undefined) {
  for (let ancestor = node; ancestor; ancestor = ancestor.parent) {
    if (ts.isFunctionLike(ancestor)) return ancestor
  }
}

function firstParameter(node: ts.SignatureDeclaration | undefined, argument: ts.Expression | undefined) {
  const name = node?.parameters[0]?.name
  return Boolean(name && ts.isIdentifier(name) && argument &&
    ts.isIdentifier(argument) && argument.text === name.text)
}

function viteModulePreload(call: ts.CallExpression, file: ts.SourceFile) {
  const scope = enclosingFunction(call.parent)
  const parentScope = enclosingFunction(scope?.parent)
  const [first, second] = call.arguments
  if (!first || !second || !ts.isPropertyAccessExpression(first) || first.name.text !== 'href' ||
    !firstParameter(scope, first.expression) || !scope || !ts.isFunctionDeclaration(scope) ||
    !parentScope || !ts.isFunctionExpression(parentScope)) return false
  const wrapper = parentScope.parent
  if (!ts.isParenthesizedExpression(wrapper) || !ts.isCallExpression(wrapper.parent) ||
    !ts.isExpressionStatement(wrapper.parent.parent) || wrapper.parent.parent.parent !== file) return false
  const body = parentScope.body.getText(file)
  return body.includes('link[rel="modulepreload"]') && body.includes('new MutationObserver(') &&
    body.includes('.rel===') && scope.getText(file).includes('.ep')
}

function piniaFileSaver(call: ts.CallExpression, argument: ts.Expression | undefined, verb: string, file: ts.SourceFile) {
  const scope = enclosingFunction(call.parent)
  if (!firstParameter(scope, argument) || !scope || !ts.isFunctionDeclaration(scope)) return false
  if (!file.text.includes('autoBom') || !file.text.includes('msSaveOrOpenBlob') ||
    !file.text.includes('could not download file')) return false
  const body = scope.getText(file)
  if (!body.includes('new XMLHttpRequest') || !body.includes('.send(')) return false
  return verb === 'GET' ? body.includes('could not download file') && body.includes('.responseType')
    : verb === 'HEAD' && body.includes('.status>=200') && body.includes('.status<=299')
}

const methods = /^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS|CONNECT|TRACE)$/i

export interface ComputedScriptResource {
  kind: string
  line: number
  status: 'vite-modulepreload' | 'pinia-file-saver' | 'unresolved'
}

export function scriptResources(file: string, source: string) {
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS)
  const pending: ts.Node[] = [parsed]
  const references: ResourceReference[] = []
  const computed: ComputedScriptResource[] = []

  function add(node: ts.Node, argument: ts.Expression | undefined, options: Omit<ResourceReference, 'value'>) {
    const literal = staticLocation(argument)
    if (literal) {
      references.push({
        ...options,
        value: literal.value,
        documentRelative: options.documentRelative && !literal.moduleBase,
      })
      return
    }

    if (!argument) return
    let status: ComputedScriptResource['status'] = 'unresolved'
    if (ts.isCallExpression(node)) {
      if (options.kind === 'fetch' && viteModulePreload(node, parsed)) status = 'vite-modulepreload'
      if (options.kind === 'XMLHttpRequest' &&
        piniaFileSaver(node, argument, literalText(node.arguments[0])?.toUpperCase() ?? '', parsed)) {
        status = 'pinia-file-saver'
      }
    }
    computed.push({
      kind: options.kind,
      status,
      line: parsed.getLineAndCharacterOfPosition(node.getStart(parsed)).line + 1,
    })
  }

  while (pending.length) {
    const node = pending.pop()
    if (!node) continue
    ts.forEachChild(node, (child) => { pending.push(child) })

    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      add(node, node.moduleSpecifier, { kind: 'JavaScript module', module: true })
      continue
    }

    if (ts.isNewExpression(node)) {
      const target = nameOf(node.expression)
      if (target && browserGlobal(node.expression, target) &&
        (target === 'Worker' || target === 'SharedWorker' || target === 'WebSocket' || target === 'EventSource')) {
        add(node, node.arguments?.[0], { kind: target, documentRelative: true })
      }
      continue
    }

    if (!ts.isCallExpression(node)) continue
    const target = nameOf(node.expression)
    const [first, second] = node.arguments
    if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      add(node, first, { kind: 'dynamic JavaScript module', module: true })
    } else if (browserGlobal(node.expression, 'importScripts')) {
      for (const url of node.arguments) add(node, url, { kind: 'worker module' })
    } else if (browserGlobal(node.expression, 'fetch')) {
      add(node, first, { kind: 'fetch', documentRelative: true })
    } else if (target === 'sendBeacon' && memberReceiver(node.expression)?.getText(parsed) === 'navigator') {
      add(node, first, { kind: 'sendBeacon', documentRelative: true })
    } else if (target === 'open' && memberReceiver(node.expression) && methods.test(literalText(first) ?? '')) {
      add(node, second, { kind: 'XMLHttpRequest', documentRelative: true })
    } else if (target === 'register' && memberReceiver(node.expression)?.getText(parsed) === 'navigator.serviceWorker') {
      add(node, first, { kind: 'service worker', documentRelative: true })
    }
  }
  return { references, computed }
}