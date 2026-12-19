const path = require('path');

const { rollup, VERSION } = require('rollup');

const { normalizePath } = require('@rollup/pluginutils');

const { getCode, testBundle } = require('../../../util/test');

const legacy = require('..');

const [rollupMajor] = VERSION.split('.').map(Number);

process.chdir(__dirname);

test('adds a default export', async () => {
  const bundle = await rollup({
    input: 'fixtures/default-export/main.js',
    plugins: [
      legacy({
        './fixtures/default-export/answer.js': 'answer'
      })
    ]
  });
  await testBundle(undefined, bundle);
});

test('adds a changed named export', async () => {
  const bundle = await rollup({
    input: 'fixtures/named-exports-changed/main.js',
    plugins: [
      legacy({
        './fixtures/named-exports-changed/answer.js': {
          answer: 'answerToLifeTheUniverseAndEverything'
        }
      })
    ]
  });
  await testBundle(undefined, bundle);
});

test('adds a nested named export', async () => {
  const bundle = await rollup({
    input: 'fixtures/named-exports-nested/main.js',
    plugins: [
      legacy({
        './fixtures/named-exports-nested/answer.js': {
          answer: 'obj.answer'
        }
      })
    ]
  });
  await testBundle(undefined, bundle);
});

test('adds a unchanged named export', async () => {
  const bundle = await rollup({
    input: 'fixtures/named-exports-unchanged/main.js',
    plugins: [
      legacy({
        './fixtures/named-exports-unchanged/answer.js': {
          answer: 'answer'
        }
      })
    ]
  });
  await testBundle(undefined, bundle);
});

test.skipIf(rollupMajor < 5)('adds exports to a module imported with attributes', async () => {
  const bundle = await rollup({
    input: 'fixtures/imported-with-attributes/main.js',
    plugins: [
      legacy({
        './fixtures/imported-with-attributes/answer.js': {
          answer: 'answer'
        }
      })
    ]
  });
  const code = await getCode(bundle, { format: 'es' });

  expect(code).toContain('export { answer };');
});

test('uses the raw id of attributed modules', () => {
  const plugin = legacy({
    './fixtures/imported-with-attributes/answer.js': {
      answer: 'answer'
    }
  });
  const rawId = normalizePath(path.resolve('./fixtures/imported-with-attributes/answer.js'));
  const transformed = plugin.transform(
    'var answer = 42;',
    `${rawId}?attributes=%7B%22type%22%3A%22javascript%22%7D`,
    { rawId }
  );

  expect(transformed.code).toContain('export { answer };');
});

test('adds exports without transform options', () => {
  const plugin = legacy({
    './fixtures/imported-with-attributes/answer.js': {
      answer: 'answer'
    }
  });
  const transformed = plugin.transform(
    'var answer = 42;',
    normalizePath(path.resolve('./fixtures/imported-with-attributes/answer.js'))
  );

  expect(transformed.code).toContain('export { answer };');
});

test('normalized paths', async () => {
  const bundle = await rollup({
    input: 'fixtures/default-export/main.js',
    plugins: [
      {
        name: 'NormalizedPath',
        resolveId(importee) {
          if (importee === './answer') {
            return normalizePath(path.resolve('./fixtures/default-export/answer.js'));
          }
          return null;
        }
      },
      legacy({
        './fixtures/default-export/answer.js': 'answer'
      })
    ]
  });
  await testBundle(undefined, bundle);
});
