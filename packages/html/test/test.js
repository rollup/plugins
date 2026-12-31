const { join } = require('path');

const { rollup } = require('rollup');
const css = require('rollup-plugin-postcss');

const { getCode } = require('../../../util/test');
const html = require('..');

// const read = (file = 'index.html') => readFileSync(join('output/', file), 'utf-8');

const output = {
  dir: 'output',
  format: 'umd'
};
process.chdir(join(__dirname, 'fixtures'));
test.sequential('default options', async () => {
  const bundle = await rollup({
    input: 'batman.js',
    plugins: [html()]
  });
  const code = await getCode(bundle, output, true);
  expect(code).toMatchSnapshot();
});
test.sequential('options', async () => {
  const bundle = await rollup({
    input: 'batman.js',
    plugins: [
      html({
        fileName: 'batman.html',
        publicPath: 'batcave/',
        title: 'Batcave',
        meta: [
          {
            charset: 'utf-8'
          },
          {
            name: 'viewport',
            content: 'minimum-scale=1, initial-scale=1, width=device-width'
          }
        ]
      })
    ]
  });
  const code = await getCode(bundle, output, true);
  expect(code).toMatchSnapshot();
});
test.sequential('iife', async () => {
  const bundle = await rollup({
    input: 'batman.js',
    plugins: [html()]
  });
  const code = await getCode(
    bundle,
    {
      dir: 'output',
      format: 'iife'
    },
    true
  );
  expect(code).toMatchSnapshot();
});
test.sequential('esm', async () => {
  const bundle = await rollup({
    input: 'batman.js',
    plugins: [html()]
  });
  const code = await getCode(
    bundle,
    {
      dir: 'output',
      format: 'es'
    },
    true
  );
  expect(code).toMatchSnapshot();
});
test.sequential.each([
  ['defaults', undefined, ''],
  ['custom attributes', { script: { defer: true } }, ' defer="true"']
])('script attributes stay local to each output and instance: %s', async (_, attributes, attrs) => {
  const originalAttributes = attributes && JSON.parse(JSON.stringify(attributes));
  const options = attributes ? { attributes } : undefined;
  const bundle = await rollup({ input: 'batman.js', plugins: [html(options)] });
  const script = async (currentBundle, format) => {
    const files = await getCode(currentBundle, { dir: 'output', format }, true);
    return files
      .find((file) => file.fileName === 'index.html')
      .source.match(/<script[^>]*><\/script>/)[0];
  };
  const es = await script(bundle, 'es');
  const iife = await script(bundle, 'iife');
  const independentBundle = await rollup({ input: 'batman.js', plugins: [html(options)] });
  const independentIife = await script(independentBundle, 'iife');

  expect(es).toBe(`<script src="batman.js"${attrs} type="module"></script>`);
  expect(iife).toBe(`<script src="batman.js"${attrs}></script>`);
  expect(independentIife).toBe(`<script src="batman.js"${attrs}></script>`);
  expect(attributes).toEqual(originalAttributes);
});
test.sequential(
  'preserves explicit script type for classic output and forces module for ES',
  async () => {
    const attributes = { script: { type: 'text/javascript', defer: true } };
    const bundle = await rollup({ input: 'batman.js', plugins: [html({ attributes })] });
    const es = await getCode(bundle, { format: 'es' }, true);
    const iife = await getCode(bundle, { format: 'iife' }, true);
    expect(es.find((file) => file.fileName === 'index.html').source).toContain(
      '<script src="batman.js" type="module" defer="true"></script>'
    );
    expect(iife.find((file) => file.fileName === 'index.html').source).toContain(
      '<script src="batman.js" type="text/javascript" defer="true"></script>'
    );
    expect(attributes).toEqual({ script: { type: 'text/javascript', defer: true } });
  }
);
test.sequential('unsupported output format', async () => {
  const warnings = [];
  const bundle = await rollup({
    input: 'batman.js',
    onwarn: (warning) => warnings.push(warning),
    plugins: [html()]
  });
  const code = await getCode(
    bundle,
    {
      dir: 'output',
      format: 'cjs'
    },
    true
  );
  expect(code).toMatchSnapshot();
  expect(warnings).toMatchSnapshot();
});
test.sequential('css', async () => {
  const bundle = await rollup({
    input: 'joker.js',
    plugins: [
      css({
        extract: true
      }),
      html()
    ]
  });
  const code = await getCode(bundle, output, true);
  expect(code).toMatchSnapshot();
});
test.sequential('attributes', async () => {
  const bundle = await rollup({
    input: 'joker.js',
    plugins: [
      css({
        extract: true
      }),
      html({
        attributes: {
          html: {
            batsignal: 'on',
            lang: 'bat'
          },
          link: {
            'data-vilian': 'joker'
          },
          script: {
            defer: true
          }
        }
      })
    ]
  });
  const code = await getCode(bundle, output, true);
  expect(code).toMatchSnapshot();
});
test.sequential('imports', async () => {
  const bundle = await rollup({
    input: 'robin.js',
    plugins: [html()]
  });
  const code = await getCode(bundle, output, true);
  expect(code).toMatchSnapshot();
});
test.sequential('dynamic_imports_not_loaded', async () => {
  const bundle = await rollup({
    input: 'catwoman.js',
    plugins: [html()]
  });
  const code = await getCode(
    bundle,
    {
      dir: 'output',
      format: 'esm'
    },
    true
  );
  expect(code).toMatchSnapshot();
});
test.sequential('template', async () => {
  const bundle = await rollup({
    input: 'batman.js',
    plugins: [
      html({
        template: () => '<html><body><main></main></body></html>'
      })
    ]
  });
  const code = await getCode(bundle, output, true);
  expect(code).toMatchSnapshot();
});
test.sequential('scripts on head', async () => {
  const bundle = await rollup({
    input: 'joker.js',
    plugins: [
      css({
        extract: true
      }),
      html({
        attributes: {
          script: {
            defer: true
          }
        },
        addScriptsToHead: true
      })
    ]
  });
  const code = await getCode(bundle, output, true);
  expect(code).toMatchSnapshot();
});
