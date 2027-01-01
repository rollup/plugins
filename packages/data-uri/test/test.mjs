import { createRequire } from 'module';
import { fileURLToPath } from 'url';

import { test, expect } from 'vitest';
import { rollup, VERSION } from 'rollup';

import dataUri from 'current-package';

import { evaluateBundle, testBundle } from '../../../util/test.js';

const DIRNAME = fileURLToPath(new URL('./fixtures', import.meta.url));
const [rollupMajor] = VERSION.split('.').map(Number);
process.chdir(DIRNAME);

test('json', async () => {
  const bundle = await rollup({
    input: 'json.js',
    plugins: [dataUri()]
  });
  const { code } = await testBundle(undefined, bundle);
  expect(code).toMatchSnapshot();
});

test('import', async () => {
  const bundle = await rollup({
    input: 'import.js',
    plugins: [dataUri()]
  });
  const { code } = await testBundle(undefined, bundle);
  expect(code).toMatchSnapshot();
});

test.each([
  ['data:application/json,%22caf%C3%A9%23+%2525%22', 'café#+%25'],
  ['data:text/javascript,export%20default%20%22100% off%22%3B', '100% off'],
  ['data:application/json;base64,%49%6D%39%72%49%67%3D%3D', 'ok']
])('decodes the data URL payload: %s', async (input, expected) => {
  const bundle = await rollup({ input, plugins: [dataUri()] });
  expect(await evaluateBundle(bundle)).toBe(expected);
});

test('bad json', async () => {
  const fn = () =>
    rollup({
      input: 'bad-json.js',
      plugins: [dataUri()]
    });
  const error = await fn().then(
    () => null,
    (caught) => caught
  );
  expect(error).not.toBeNull();
  const { code, plugin, pluginCode } = error;
  expect({ code, plugin, pluginCode }).toMatchSnapshot();
});

test('base64', async () => {
  const bundle = await rollup({
    input: 'base64.js',
    plugins: [dataUri()]
  });
  const { code } = await testBundle(undefined, bundle);
  expect(code).toMatchSnapshot();
});

test.skipIf(rollupMajor < 5)('attributes', async () => {
  const bundle = await rollup({
    input: 'attributes.js',
    plugins: [dataUri()]
  });
  const { code } = await testBundle(undefined, bundle);
  expect(code).toMatchSnapshot();
});

test('load without hook options', () => {
  const plugin = dataUri();
  const id = 'data:text/javascript, export default 42;';
  plugin.resolveId(id);
  expect(plugin.load(id)).toBe(' export default 42;');
});

test('load with attributed id', () => {
  const plugin = dataUri();
  const id = 'data:text/javascript, export default 42;';
  plugin.resolveId(id);
  expect(plugin.load(`${id}?attributes=%7B%22type%22%3A%22json%22%7D`, { rawId: id })).toBe(
    ' export default 42;'
  );
});

test('works as CJS plugin', async () => {
  const require = createRequire(import.meta.url);
  const dataUriCjs = require('current-package');
  const bundle = await rollup({
    input: 'json.js',
    plugins: [dataUriCjs()]
  });
  const { code } = await testBundle(undefined, bundle);
  expect(code).toMatchSnapshot();
});
