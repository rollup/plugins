import { walk } from 'estree-walker';
import MagicString from 'magic-string';

export const getRequireMarker = (chunkId) => `\0commonjs-require:${chunkId}`;

// Node has already selected the "module.exports" value. A namespace wrapper
// and a user object with a default property can be indistinguishable at runtime.
// Follow the generated binding back to require(), leaving ESM imports alone.
export function renderExternalRequires(code, ast, marker, sourceMap) {
  const required = new Set();
  const namespaces = new Map();
  for (const statement of ast.body) {
    if (statement.type === 'VariableDeclaration') {
      for (const { id, init } of statement.declarations) {
        if (init?.type === 'CallExpression' && init.arguments.length === 1) {
          const [argument] = init.arguments;
          if (init.callee.name === 'require') {
            required.add(id.name);
          } else if (required.has(argument.name)) {
            namespaces.set(id.name, argument.name);
          }
        }
      }
    }
  }
  const result = new MagicString(code);
  walk(ast, {
    enter(node) {
      if (node.type === 'CallExpression' && node.arguments[1]?.value === marker) {
        const [namespace, flag] = node.arguments;
        const binding = namespaces.get(namespace.name);
        if (binding) result.overwrite(namespace.start, namespace.end, binding);
        result.overwrite(flag.start, flag.end, 'true');
      }
    }
  });
  return { code: result.toString(), map: sourceMap ? result.generateMap({ hires: true }) : null };
}
