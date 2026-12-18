const { readFileSync } = require('fs');
const path = require('path');

const { rollup } = require('rollup');

const strip = require('..');

const virtualModules = (modules) => {
  return {
    name: 'virtual-modules',
    resolveId(source) {
      return source in modules ? source : null;
    },
    load(id, { rawId }) {
      return modules[rawId] ?? null;
    }
  };
};

const transformInBuild = async (code, id, options) => {
  let transformedCode;
  let combinedMap;
  const bundle = await rollup({
    input: id,
    plugins: [
      virtualModules({ [id]: code }),
      strip(options),
      {
        name: 'capture',
        transform(transformed) {
          transformedCode = transformed;
          combinedMap = this.getCombinedSourcemap();
          return null;
        }
      }
    ]
  });
  await bundle.close();
  return { code: transformedCode, map: combinedMap };
};

const compare = async (fixture, options) => {
  const filename = path.resolve(`test/fixtures/${fixture}/input.js`);
  const code = readFileSync(filename, 'utf-8');
  const { code: transformedCode } = await transformInBuild(code, filename, options);
  expect(transformedCode).toMatchSnapshot();
};

const buildFixture = async (fixture, file, options) => {
  const bundle = await rollup({
    input: path.resolve(`test/fixtures/${fixture}/${file}`),
    plugins: [strip(options)]
  });
  const { output } = await bundle.generate({ format: 'es' });
  await bundle.close();
  return output[0].code;
};

const base64Digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const decodeVlqValues = (segment) => {
  const values = [];
  let value = 0;
  let shift = 0;

  for (const character of segment) {
    const digit = base64Digits.indexOf(character);
    value += (digit % 32) * 2 ** shift;

    if (digit < 32) {
      values.push(value % 2 === 1 ? -(value - 1) / 2 : value / 2);
      value = 0;
      shift = 0;
    } else {
      shift += 5;
    }
  }

  return values;
};

const originalLineOf = ({ mappings }, generatedLine) => {
  const lines = mappings.split(';');
  const segments = [
    ...lines.slice(0, generatedLine - 1).flatMap((line) => line.split(',')),
    lines[generatedLine - 1].split(',')[0]
  ];

  return (
    segments
      .filter(Boolean)
      .reduce((line, segment) => line + (decodeVlqValues(segment)[2] ?? 0), 0) + 1
  );
};

test('can be configured to make no changes', async () => {
  await compare('no-changes', {
    labels: [],
    functions: [],
    debugger: false
  });
});

test('does not register a transform hook when there is nothing to remove', () => {
  expect(strip({ labels: [], functions: [], debugger: false }).transform).toBeUndefined();
});

test('excluded files do not get changed', async () => {
  await compare('excluded-not-changed', { exclude: `**/excluded-not-changed/input.js` });
});

test('removes debugger statements', async () => {
  await compare('debugger');
});

test('does not remove debugger statements with debugger: false', async () => {
  await compare('debugger-false', { debugger: false });
});

test('empty functions list leaves console statements', async () => {
  await compare('no-changes', { functions: [] });
});

test('removes console statements', async () => {
  await compare('console');
});

test('removes assert statements', async () => {
  await compare('assert');
});

test('empty functions list leaves assert statements', async () => {
  await compare('assert', { functions: [] });
});

test('leaves console statements if custom functions are provided', async () => {
  await compare('console-custom', { functions: ['console.log'] });
});

test('removes custom functions', async () => {
  await compare('custom', { functions: ['debug', 'custom.*'] });
});

test('rewrites inline call expressions (not expression statements) as void 0', async () => {
  await compare('inline-call-expressions');
});

test('rewrites inline if expressions as void 0', async () => {
  await compare('inline-if');
});

test('rewrites expressions as void 0 in lambdas', async () => {
  await compare('lambda-void', { functions: ['console.warn'] });
});

test('removes expressions in if blocks', async () => {
  await compare('if-block');
});

test('removes methods of this', async () => {
  await compare('this-method', { functions: ['this.*'] });
});

test('removes super calls', async () => {
  await compare('super-method', { functions: ['super.log'] });
});

test('replaces case body with void 0', async () => {
  await compare('switch-case');
});

test('rewrites inline while expressions as void 0', async () => {
  await compare('inline-while');
});

test('supports object destructuring assignments with default values', async () => {
  await compare('object-destructuring-default');
});

test('removes labeled blocks', async () => {
  await compare('label-block', { labels: ['untesttest'] });
});

test('removes multiple labeled blocks', async () => {
  await compare('label-block-multiple', { labels: ['first', 'second'] });
});

test('only removes specified blocks', async () => {
  await compare('label-block-discriminate', { labels: ['second'] });
});

test('removes labeled blocks when filtered function is present', async () => {
  await compare('label-block', { labels: ['unittest'], functions: ['console.*'] });
});

test('removes labeled blocks when functions list is empty', async () => {
  await compare('label-block', { labels: ['unittest'], functions: [] });
});

test('whitespace between label and colon is accepted', async () => {
  await compare('label-whitespace', { labels: ['unittest'], functions: ['console.*'] });
});

test('removing a label also works for expressions', async () => {
  await compare('label-expression', { labels: ['unittest'] });
});

test('the same label can occur multiple times and all are removed', async () => {
  await compare('label-multiple-times', { labels: ['unittest'] });
});

test('removes labeled even with awkward spacing', async () => {
  await compare('label-awkward-spacing', { labels: ['unittest'], functions: ['console.*'] });
});

test('spaces around . in function calls are accepted', async () => {
  await compare('functions-spaced', { labels: ['unittest'], functions: ['Test.f'] });
});

test('function calls without object are replaced with (void 0)', async () => {
  await compare('functions-direct', { labels: ['unittest'], functions: ['f'] });
});

test('strips modules that are imported with attributes', async () => {
  const code = await buildFixture('import-attributes', 'main.js', { include: '**/target.js' });

  expect(code).not.toContain('console.log');
  expect(code).toContain("return 'target'");
});

test('does not strip virtual modules', async () => {
  const virtualId = '\0virtual-helper.js';
  const bundle = await rollup({
    input: virtualId,
    plugins: [virtualModules({ [virtualId]: "console.log('virtual');" }), strip()]
  });
  const { output } = await bundle.generate({ format: 'es' });
  await bundle.close();

  expect(output[0].code).toContain('console.log');
});

test('reports parse errors with the plain path instead of the attribute-encoded id', async () => {
  const entryId = 'entry.js';
  const brokenId = 'broken.js';

  await expect(
    rollup({
      input: entryId,
      plugins: [
        virtualModules({
          [entryId]: `import { broken } from '${brokenId}' with { type: 'javascript' };\nexport default broken;\n`,
          [brokenId]: 'console.log(\n'
        }),
        strip()
      ]
    })
  ).rejects.toMatchObject({
    message: expect.stringMatching(/ in broken\.js$/),
    plugin: 'strip',
    pluginCode: 'PARSE_ERROR'
  });
});

test('maps unedited code to its original position', async () => {
  const code = "foo();\nconsole.log('stripped');\nbar();";
  const { map } = await transformInBuild(code, 'input.js');

  expect(originalLineOf(map, 2)).toBe(3);
});

test('does not contribute a sourcemap when sourceMap is false', async () => {
  const code = "foo();\nconsole.log('stripped');\nbar();";
  const { map } = await transformInBuild(code, 'input.js', { sourceMap: false });

  expect(originalLineOf(map, 2)).toBe(2);
});
