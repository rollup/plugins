const { rollup, VERSION } = require('rollup');

const inject = require('..');

const [rollupMajor] = VERSION.split('.').map(Number);

const modules = {
  'cli.js': '#!/usr/bin/env node\nconsole.log($);\n',
  'entry.js': 'export default $;',
  'injected.js': "export default 'inject-sentinel-value';"
};

const modulesPlugin = {
  name: 'modules',
  resolveId: (id) => (id in modules ? id : null),
  load: (id) => (id in modules ? modules[id] : null)
};

test('injects imports in a real build', async () => {
  const bundle = await rollup({
    input: 'entry.js',
    plugins: [modulesPlugin, inject({ $: 'injected.js' })]
  });
  const { output } = await bundle.generate({ format: 'es' });
  expect(output).toHaveLength(1);
  expect(output[0].code).toContain('inject-sentinel-value');
});

// older versions of Rollup remove the hashbang
test.skipIf(rollupMajor < 3)('keeps a hashbang at the start of the file', async () => {
  const bundle = await rollup({
    input: 'cli.js',
    plugins: [modulesPlugin, inject({ $: 'injected.js' })]
  });
  const { output } = await bundle.generate({ format: 'es' });
  expect(output[0].code.startsWith('#!/usr/bin/env node\n')).toBe(true);
  expect(output[0].code).toContain('inject-sentinel-value');
});

test.skipIf(rollupMajor < 5)('injects into modules imported with attributes', async () => {
  const bundle = await rollup({
    input: 'test/fixtures/attributes/entry.js',
    external: ['node:buffer'],
    plugins: [
      inject({
        include: '**/target.js',
        modules: { Buffer: ['node:buffer', 'Buffer'] }
      })
    ]
  });

  const { output } = await bundle.generate({ format: 'es' });

  expect(output[0].code).toContain("from 'node:buffer'");
});
