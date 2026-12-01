const path = require('path');

const { rollup, VERSION } = require('rollup');

const { nodeResolve } = require('..');
const { evaluateBundle, getCode } = require('../../../util/test');

const FIXTURES = path.join(__dirname, 'fixtures', 'import-attributes');
const [rollupMajor] = VERSION.split('.').map(Number);

test.skipIf(rollupMajor < 5)(
  'maps .js imports to .ts files in TypeScript modules imported with attributes',
  async () => {
    const bundle = await rollup({
      input: path.join(FIXTURES, 'entry.js'),
      plugins: [nodeResolve({ extensions: ['.js', '.ts'] })]
    });
    const code = await getCode(bundle, { format: 'es' });
    expect(code).toContain(`var deep = 'deep';`);
  }
);

test.skipIf(rollupMajor < 5)(
  'returns the empty module for browser field mappings to false on attribute imports',
  async () => {
    const bundle = await rollup({
      input: path.join(FIXTURES, 'browser-false.js'),
      plugins: [nodeResolve({ mainFields: ['browser', 'main'] })]
    });
    const code = await getCode(bundle, { format: 'es' });
    expect(code).toContain('var httpTracker = {};');
  }
);

test.skipIf(rollupMajor < 5)('applies browser field mappings of attributed importers', async () => {
  const bundle = await rollup({
    input: path.join(FIXTURES, 'browser-map.js'),
    plugins: [nodeResolve({ mainFields: ['browser', 'main'] })]
  });
  expect(await evaluateBundle(bundle)).toBe(43);
});
