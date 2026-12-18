/* eslint-disable no-param-reassign */
const whitespace = /\s/;

function getName(node) {
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'ThisExpression') return 'this';
  if (node.type === 'Super') return 'super';

  return null;
}

function flatten(node) {
  const parts = [];

  while (node.type === 'MemberExpression') {
    if (node.computed) return null;

    parts.unshift(node.property.name);
    node = node.object;
  }

  const name = getName(node);

  if (!name) return null;

  parts.unshift(name);
  return parts.join('.');
}

function isBlock(node) {
  return node && (node.type === 'BlockStatement' || node.type === 'Program');
}

function removeWithPrecedingWhitespace(node, codeEditor) {
  const { original } = codeEditor;
  let { start } = node;

  while (whitespace.test(original[start - 1])) start -= 1;

  codeEditor.remove(start, node.end);
}

function removeStatement(node, codeEditor) {
  if (isBlock(node.parent)) {
    removeWithPrecedingWhitespace(node, codeEditor);
  } else {
    codeEditor.overwrite(node.start, node.end, '(void 0);');
  }
}

function removeExpression(node, codeEditor) {
  if (node.parent.type === 'ExpressionStatement') {
    removeStatement(node.parent, codeEditor);
  } else {
    codeEditor.overwrite(node.start, node.end, '(void 0)');
  }
}

export default function strip(options = {}) {
  const removeDebuggerStatements = options.debugger !== false;
  const sourceMap = options.sourceMap !== false;

  const functions = (options.functions || ['console.*', 'assert.*']).map((keypath) =>
    keypath.replace(/\*/g, '\\w+').replace(/\./g, '\\s*\\.\\s*')
  );
  const labels = options.labels || [];

  const removalTargets = [...functions, ...labels.map((label) => `${label}\\s*:`)];
  if (removeDebuggerStatements) {
    removalTargets.push('debugger\\b');
  }

  if (removalTargets.length === 0) {
    return { name: 'strip' };
  }

  const strippedFunctionKeypath = new RegExp(`^(?:${functions.join('|')})$`);
  const mayContainRemovalTarget = new RegExp(`\\b(?:${removalTargets.join('|')})`);

  const visitors = {};
  if (removeDebuggerStatements) {
    visitors.DebuggerStatement = (node, { codeEditor }) => {
      removeStatement(node, codeEditor);
    };
  }
  if (labels.length > 0) {
    visitors.LabeledStatement = (node, { codeEditor, skipChildren }) => {
      if (!labels.includes(node.label.name)) return;
      removeStatement(node, codeEditor);
      skipChildren();
    };
  }
  if (functions.length > 0) {
    visitors.CallExpression = (node, { codeEditor, skipChildren }) => {
      const keypath = flatten(node.callee);
      if (!keypath || !strippedFunctionKeypath.test(keypath)) return;
      removeExpression(node, codeEditor);
      skipChildren();
    };
  }

  return {
    name: 'strip',

    transform: {
      filter: {
        id: {
          include: options.include || '**/*.js',
          exclude: options.exclude
        },
        code: mayContainRemovalTarget
      },

      async handler(code, id, { rawId }) {
        const { codeEditor } = await this.parseAndWalk(code, visitors, {
          codeEditor: sourceMap ? true : { scopes: false }
        }).catch((error) => {
          error.message += ` in ${rawId}`;
          throw error;
        });

        if (!codeEditor.hasChanged()) {
          return null;
        }

        return {
          code: codeEditor.toString(),
          map: sourceMap ? codeEditor.generateMap() : null
        };
      }
    }
  };
}
