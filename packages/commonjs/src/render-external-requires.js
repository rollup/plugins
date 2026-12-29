import { walk } from 'estree-walker';
import MagicString from 'magic-string';

export const getRequireMarker = (chunkId) => `\0commonjs-require:${chunkId}`;

// Node has already selected the "module.exports" value. A namespace wrapper
// and a user object with a default property can be indistinguishable at runtime.
// Follow the generated binding back to require(), leaving ESM imports alone.
export function renderExternalRequires(code, ast, marker, sourceMap) {
  const result = new MagicString(code);
  // A banner/footer can wrap the entire chunk in a function. Keep each block's
  // generated bindings separate from identically named variables in user code.
  const blocks = [];
  walk(ast, {
    enter(node) {
      if (node.type === 'Program' || node.type === 'BlockStatement') {
        blocks.push(new Map());
      }
      const bindings = blocks[blocks.length - 1];
      if (node.type === 'VariableDeclarator') {
        const { id, init } = node;
        if (init?.type === 'CallExpression' && init.arguments.length === 1) {
          const [argument] = init.arguments;
          if (init.callee.name === 'require') {
            bindings.set(id.name, id.name);
          } else if (bindings.has(argument.name)) {
            bindings.set(id.name, bindings.get(argument.name));
          }
        }
      }
      if (node.type === 'CallExpression' && node.arguments[1]?.value === marker) {
        const [namespace, flag] = node.arguments;
        const binding = bindings.get(namespace.name);
        if (binding && binding !== namespace.name) {
          result.overwrite(namespace.start, namespace.end, binding);
        }
        result.overwrite(flag.start, flag.end, 'true');
      }
    },
    leave(node) {
      if (node.type === 'Program' || node.type === 'BlockStatement') blocks.pop();
    }
  });
  return { code: result.toString(), map: sourceMap ? result.generateMap({ hires: true }) : null };
}
