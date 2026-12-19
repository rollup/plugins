const { rollup, VERSION } = require('rollup');

const virtual = require('..');

const [rollupMajor] = VERSION.split('.').map(Number);

test('bundles virtual modules with rollup', async () => {
  const bundle = await rollup({
    input: 'entry',
    plugins: [
      virtual({
        entry: "import value from './dep.js'; export default value;",
        'dep.js': 'export default "virtual-test-value";'
      })
    ]
  });
  const { output } = await bundle.generate({ format: 'es' });
  expect(output).toHaveLength(1);
  expect(output[0].code).toContain('virtual-test-value');
});

test.skipIf(rollupMajor < 5)(
  'bundles virtual modules imported with import attributes',
  async () => {
    const bundle = await rollup({
      input: 'entry',
      plugins: [
        virtual({
          entry:
            "import a from 'foo' with { type: 'virtual' }; import b from './src/main.js' with { foo: 'bar' }; export default [a, b];",
          foo: 'export default 42',
          'src/main.js': "import value from './foo.js' with { bar: 'baz' }; export default value;",
          'src/foo.js': 'export default 99'
        })
      ]
    });

    const { output } = await bundle.generate({ format: 'es' });
    expect(output).toHaveLength(1);
    expect(output[0].code).toMatchInlineSnapshot(`
    "var a = 42;

    var value = 99;

    var _virtual_entry = [a, value];

    export { _virtual_entry as default };
    "
  `);
  }
);
