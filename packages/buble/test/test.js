const rollup = require('rollup');

const buble = require('..');

const [rollupMajor] = rollup.VERSION.split('.').map(Number);

process.chdir(__dirname);

const getChunksFromGenerated = (generated) => {
  if (generated.output) {
    return generated.output.length
      ? generated.output
      : Object.keys(generated.output).map((chunkName) => generated.output[chunkName]);
  }
  return [generated];
};

function getChunksFromBundle(bundle) {
  return bundle
    .generate({
      format: 'es'
    })
    .then(getChunksFromGenerated);
}

test('transforms files', async () => {
  const bundle = await rollup.rollup({
    input: `${__dirname}/fixtures/basic/main.js`,
    plugins: [buble()]
  });
  const generated = await getChunksFromBundle(bundle);
  expect(generated.length).toBe(1);
  expect(generated[0].code).toBe(
    `function main () { return 42; }\n\n${
      rollupMajor < 2 ? 'export default main;\n' : 'export { main as default };\n'
    }`
  );
});

test.skipIf(rollupMajor < 5)('transforms files that are imported with attributes', async () => {
  const bundle = await rollup.rollup({
    input: `${__dirname}/fixtures/import-attributes/entry.js`,
    plugins: [buble({ include: '**/target.js' })]
  });
  const generated = await getChunksFromBundle(bundle);
  expect(generated.length).toBe(1);
  expect(generated[0].code).toBe(
    'function target () { return 42; }\n\nexport { target as default };\n'
  );
});

test('reports the plain file name for errors in modules imported with attributes', () => {
  const rawId = `${__dirname}/fixtures/import-attributes/target.js`;
  const plugin = buble({ include: '**/target.js' });
  expect(() =>
    plugin.transform(
      'export default const;',
      `${rawId}?attributes=%7B%22type%22%3A%22javascript%22%7D`,
      {
        rawId
      }
    )
  ).toThrow(expect.objectContaining({ loc: expect.objectContaining({ file: rawId }) }));
});
