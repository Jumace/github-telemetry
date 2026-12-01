import ts from "typescript"

export type TypeScriptFunction = {
  name: string
  kind: "function" | "method" | "arrow"
  bodyHash: string
}

function hash(value: string): string {
  let result = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index)
    result = Math.imul(result, 16777619)
  }
  return (result >>> 0).toString(16)
}

function functionName(node: ts.FunctionLikeDeclarationBase): string {
  if (node.name && ts.isIdentifier(node.name)) return node.name.text
  if (ts.isMethodDeclaration(node) && node.name) return node.name.getText()
  return "<anonymous>"
}

export function parseTypeScriptFunctions(source: string, fileName = "file.ts"): TypeScriptFunction[] {
  const file = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true)
  const functions: TypeScriptFunction[] = []

  const visit = (node: ts.Node): void => {
    if (ts.isFunctionDeclaration(node) && node.body) {
      functions.push({ name: functionName(node), kind: "function", bodyHash: hash(node.getText(file)) })
    } else if (ts.isMethodDeclaration(node) && node.body) {
      functions.push({ name: functionName(node), kind: "method", bodyHash: hash(node.getText(file)) })
    } else if (ts.isVariableDeclaration(node) && node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) {
      functions.push({
        name: ts.isIdentifier(node.name) ? node.name.text : node.name.getText(file),
        kind: "arrow",
        bodyHash: hash(node.getText(file))
      })
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return functions
}
