/* eslint-disable consistent-return */

const { basename, join } = require('path');

const { rollup, VERSION } = require('rollup');

const replace = require('..');

const { execute, getOutputFromGenerated } = require('./helpers/util');

const [rollupMajor] = VERSION.split('.').map(Number);

test('does not mutate the values map properties', async () => {
  const valuesMap = {
    ANSWER: '42'
  };
  const bundle = await rollup({
    input: 'main.js',
    plugins: [
      replace({
        values: valuesMap
      }),
      {
        resolveId(id) {
          return id;
        },
        load(importee) {
          if (importee === 'main.js') {
            return 'log(ANSWER);';
          }
        }
      }
    ]
  });
  const { code } = getOutputFromGenerated(
    await bundle.generate({
      format: 'es'
    })
  );
  expect(code.trim()).toBe('log(42);');
  expect(valuesMap).toEqual({
    ANSWER: '42'
  });
});
test.skipIf(rollupMajor < 3)('can be configured with output plugins', async () => {
  const bundle = await rollup({
    input: 'main.js',
    plugins: [
      {
        resolveId(id) {
          return id;
        },
        load(importee) {
          if (importee === 'main.js') {
            return 'log("environment", process.env.NODE_ENV);';
          }
        }
      }
    ]
  });
  const { code, map } = getOutputFromGenerated(
    await bundle.generate({
      format: 'es',
      sourcemap: true,
      plugins: [
        replace({
          'process.env.NODE_ENV': JSON.stringify('production'),
          delimiters: ['', '']
        })
      ]
    })
  );
  expect(code.trim()).toBe('log("environment", "production");\n//# sourceMappingURL=main.js.map');
  expect(map).toBeTruthy();
});
test('passes the rawId to replacement functions', () => {
  const { transform } = replace({
    include: /target\.js$/,
    values: {
      TARGET_ID(id) {
        return JSON.stringify(id);
      }
    }
  });
  const rawId = '/project/target.js';
  const transformed = transform(
    'log(TARGET_ID);',
    `${rawId}?attributes=%7B%22type%22%3A%22x%22%7D`,
    {
      rawId,
      attributes: { type: 'x' }
    }
  );
  expect(transformed.code).toBe(`log(${JSON.stringify(rawId)});`);
});

test('falls back to the id when no transform options are passed', () => {
  const { transform } = replace({
    include: /target\.js$/,
    values: {
      TARGET_ID(id) {
        return JSON.stringify(id);
      }
    }
  });
  const id = '/project/target.js';
  expect(transform('log(TARGET_ID);', id).code).toBe(`log(${JSON.stringify(id)});`);
});

test.skipIf(rollupMajor < 5)('passes the rawId to replacement functions in bundles', async () => {
  const bundle = await rollup({
    input: join(__dirname, 'fixtures', 'import-attributes', 'main.js'),
    plugins: [
      replace({
        include: '**/target.js',
        values: {
          TARGET_ID(id) {
            return JSON.stringify(basename(id));
          }
        }
      })
    ]
  });
  const { code } = getOutputFromGenerated(await bundle.generate({ format: 'cjs' }));
  expect(execute(code)).toBe('target.js');
});

process.chdir(join(__dirname, 'fixtures', 'form', 'assignment'));
test.sequential('no explicit setting of preventAssignment', async () => {
  // eslint-disable-next-line no-undefined
  const possibleValues = [undefined, true, false];
  for await (const value of possibleValues) {
    const warnings = [];
    await rollup({
      input: 'input.js',
      onwarn: ({ code, message, plugin }) => warnings.push({ code, message, plugin }),
      plugins: [
        replace({
          preventAssignment: value
        })
      ]
    });
    expect(warnings).toMatchSnapshot();
  }
});
