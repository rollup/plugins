const fs = require('fs');
const path = require('path');
const os = require('os');

const acorn = require('acorn');

const inject = require('..');

const context = {
  parse: (code) =>
    acorn.parse(code, {
      sourceType: 'module',
      ecmaVersion: 9
    })
};

const readFixture = (fixture) =>
  fs.readFileSync(path.resolve(`test/fixtures/${fixture}/input.js`), 'utf-8');

const transform = (fixture, options) => {
  const input = readFixture(fixture);
  const output = inject(options).transform.call(
    context,
    input,
    path.resolve(`test/fixtures/${fixture}/input.js`)
  );

  return output ? output.code : input;
};

const compare = (fixture, options) => {
  expect(transform(fixture, options)).toMatchSnapshot();
};

test('inserts a default import statement', () => {
  compare('basic', { $: 'jquery' });
});

test('uses the modules property', () => {
  compare('basic', {
    modules: { $: 'jquery' }
  });
});

test('escapes apostrophes in module name', () => {
  compare('basic', { $: "d'oh" });
});

// backslash is path separator on Windows,
// so it cannot appear within filename
const testIfNotWindows = os.platform() === 'win32' ? test.skip : test;

testIfNotWindows('escapes backslashes in module name', () => {
  expect(transform('basic', { $: 'slash\\back' })).toContain(
    "import { default as $ } from 'slash\\\\back';"
  );
});

test('inserts a named import statement', () => {
  compare('named', { Promise: ['es6-promise', 'Promise'] });
});

test('overwrites keypaths', () => {
  compare('keypaths', {
    'Object.assign': 'fixtures/keypaths/polyfills/object-assign.js'
  });
});

test('ignores existing imports', () => {
  compare('existing', { $: 'jquery' });
});

test('handles shadowed variables', () => {
  compare('shadowing', { $: 'jquery' });
});

test('handles shorthand properties', () => {
  compare('shorthand', { Promise: ['es6-promise', 'Promise'] });
});

test('handles shorthand properties (as assignment)', () => {
  compare('shorthand-assignment', { Promise: ['es6-promise', 'Promise'] });
});

test('handles shorthand properties in function', () => {
  compare('shorthand-func', { Promise: ['es6-promise', 'Promise'] });
});

test('handles shorthand properties in function (as fallback value)', () => {
  compare('shorthand-func-fallback', { Promise: ['es6-promise', 'Promise'] });
});

test('handles redundant keys', () => {
  compare('redundant-keys', {
    Buffer: 'Buffer',
    'Buffer.isBuffer': 'is-buffer'
  });
});

test('generates * imports', () => {
  compare('import-namespace', { foo: ['foo', '*'] });
});

test('transpiles non-JS files but handles failures to parse', () => {
  compare('non-js', { relative: ['path', 'relative'] });
});

test('ignores check isReference is false', () => {
  compare('is-reference', { bar: 'path' });
});

test('reports parse errors with the raw id', () => {
  const filename = path.resolve('test/fixtures/basic/input.js');
  const posixFilename = filename.split(path.sep).join('/');
  const warnings = [];
  const output = inject({ $: 'jquery' }).transform.call(
    {
      parse: context.parse,
      warn: (warning) => warnings.push(warning)
    },
    'const $ = ;',
    `${filename}?attributes=${encodeURIComponent('{"type":"json"}')}`,
    { rawId: filename }
  );

  expect(output).toBeNull();
  expect(warnings).toHaveLength(1);
  expect(warnings[0].code).toBe('PARSE_ERROR');
  expect(warnings[0].message).toBe(
    `@rollup/plugin-inject: failed to parse ${posixFilename}. Consider restricting the plugin to particular files via options.include`
  );
});

test('does not inject a module into itself when the id has import attributes', () => {
  const id = 'process/browser.js';
  const output = inject({ process: id }).transform.call(
    context,
    'export default process;',
    `${id}?attributes=${encodeURIComponent('{"type":"json"}')}`,
    { rawId: id }
  );

  expect(output.code).toBe('export default process;');
});

test.each(['\n', '\r\n', '\r', '\u2028', '\u2029'])(
  'inserts imports after a hashbang which ends with %j',
  (lineTerminator) => {
    const hashbang = `#!/usr/bin/env node${lineTerminator}`;
    const output = inject({ $: 'jquery' }).transform.call(
      { parse: (code) => acorn.parse(code, { sourceType: 'module', ecmaVersion: 2023 }) },
      `${hashbang}$();`,
      'cli.js'
    );

    expect(output.code).toBe(`${hashbang}import { default as $ } from 'jquery';\n\n$();`);
  }
);
