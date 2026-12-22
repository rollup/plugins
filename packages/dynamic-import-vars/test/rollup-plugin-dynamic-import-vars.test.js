/* eslint-disable no-template-curly-in-string */

const nodeFileSystem = require('fs/promises');
const path = require('path');

const { rollup } = require('rollup');

const dynamicImportVars = require('current-package');

const PLUGIN_NAME = 'rollup-plugin-dynamic-import-variables';

process.chdir(path.join(__dirname, 'fixtures'));

const virtualModules = (modules) => {
  return {
    name: 'virtual-modules',
    load(id, { rawId }) {
      return modules[rawId.replace(/^\0/, '')];
    },
    resolveId(source) {
      return source in modules ? `\0${source}` : null;
    }
  };
};

const buildFixture = async (input, options, { before = [], after = [] } = {}) => {
  const bundle = await rollup({
    input,
    plugins: [...before, dynamicImportVars(options), ...after]
  });
  try {
    return await bundle.generate({ format: 'es' });
  } finally {
    await bundle.close();
  }
};

const captureTransform = (fixtureName) => {
  const captured = {};
  const plugin = {
    name: 'capture-transform',
    transform(code, id) {
      if (id.includes(fixtureName)) captured.code = code;
      return null;
    }
  };
  return { captured, plugin };
};

const facadeIds = (...fixtures) =>
  fixtures.map((fixture) => require.resolve(`./fixtures/${fixture}`));

const createDirectoryEntry = (name, kind, { symlink = false } = {}) => {
  return {
    isDirectory: () => kind === 'directory',
    isFile: () => kind === 'file',
    isSymbolicLink: () => symlink,
    name
  };
};

const createFileStats = () => {
  return {
    isDirectory: () => false,
    isFile: () => true,
    isSymbolicLink: () => false
  };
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

const lineOf = (code, text) => code.slice(0, code.indexOf(text)).split('\n').length;

test('single dir', async () => {
  const { output } = await buildFixture('fixture-single-dir.js');
  expect(output.map((chunk) => chunk.facadeModuleId)).toEqual(
    facadeIds('fixture-single-dir.js', 'module-dir-a/module-a-1.js', 'module-dir-a/module-a-2.js')
  );
  expect(output[0].code).toMatchSnapshot();
});

test('multiple dirs', async () => {
  const { output } = await buildFixture('fixture-multiple-dirs.js');
  expect(output.map((chunk) => chunk.facadeModuleId)).toEqual(
    facadeIds(
      'fixture-multiple-dirs.js',
      'module-dir-a/module-a-1.js',
      'module-dir-a/module-a-2.js',
      'module-dir-b/module-b-1.js',
      'module-dir-b/module-b-2.js',
      'sub-dir/fixture-upwards-path.js'
    )
  );
  expect(output[0].code).toMatchSnapshot();
});

test('upwards dir path', async () => {
  const { output } = await buildFixture('sub-dir/fixture-upwards-path');
  expect(output.map((chunk) => chunk.facadeModuleId)).toEqual(
    facadeIds(
      'sub-dir/fixture-upwards-path.js',
      'module-dir-a/module-a-1.js',
      'module-dir-a/module-a-2.js'
    )
  );
  expect(output[0].code).toMatchSnapshot();
});

test('complex concatenation', async () => {
  const { output } = await buildFixture('fixture-complex-concat.js');
  expect(output.map((chunk) => chunk.facadeModuleId)).toEqual(
    facadeIds(
      'fixture-complex-concat.js',
      'module-dir-a/module-a-1.js',
      'module-dir-a/module-a-2.js',
      'module-dir-b/module-b-1.js',
      'module-dir-b/module-b-2.js'
    )
  );
  expect(output[0].code).toMatchSnapshot();
});

test('own directory', async () => {
  const { output } = await buildFixture('fixture-own-dir.js');
  expect(output.map((chunk) => chunk.facadeModuleId)).toEqual(
    facadeIds('fixture-own-dir.js', 'root-module-a.js', 'root-module-b.js')
  );
  expect(output[0].code).toMatchSnapshot();
});

test('multiple dynamic imports', async () => {
  const { output } = await buildFixture('fixture-multiple-imports.js');
  expect(output.map((chunk) => chunk.facadeModuleId)).toEqual(
    facadeIds(
      'fixture-multiple-imports.js',
      'module-dir-a/module-a-1.js',
      'module-dir-a/module-a-2.js',
      'module-dir-b/module-b-1.js',
      'module-dir-b/module-b-2.js',
      'sub-dir/fixture-upwards-path.js'
    )
  );
  expect(output[0].code).toMatchSnapshot();
});

test("doesn't change imports that should not be changed", async () => {
  const { output } = await buildFixture('fixture-unchanged.js');
  expect(output.map((chunk) => chunk.facadeModuleId)).toEqual(
    facadeIds('fixture-unchanged.js', 'module-dir-a/module-a-2.js')
  );
  expect(output[0].code).toMatchSnapshot();
});

test('can exclude files', async () => {
  const { output } = await buildFixture('fixture-excluded.js', {
    exclude: ['fixture-excluded.js']
  });
  expect(output.map((chunk) => chunk.facadeModuleId)).toEqual(facadeIds('fixture-excluded.js'));
  expect(output[0].code).toMatchSnapshot();
});

test('reports an invalid variable import with a plugin code', async () => {
  const error = await buildFixture('fixture-extensionless.js').catch((thrown) => thrown);
  expect(error.message).toContain('A file extension must be included');
  expect(error.plugin).toBe(PLUGIN_NAME);
  expect(error.pluginCode).toBe('INVALID_DYNAMIC_IMPORT');
});

test('keeps import attributes in the generated imports', async () => {
  const { captured, plugin } = captureTransform('fixture-dynamic-attributes');
  const { output } = await buildFixture('fixture-dynamic-attributes.js', {}, { after: [plugin] });
  expect(output.map((chunk) => chunk.facadeModuleRawId)).toEqual(
    facadeIds(
      'fixture-dynamic-attributes.js',
      'module-dir-a/module-a-1.js',
      'module-dir-a/module-a-2.js'
    )
  );
  expect(output.some((chunk) => chunk.facadeModuleId !== chunk.facadeModuleRawId)).toBe(true);
  expect(captured.code).toContain(
    "return import('./module-dir-a/module-a-1.js', { with: { type: 'css' } });"
  );
});

test('resolves dynamic imports of modules imported with attributes', async () => {
  const { output } = await buildFixture('fixture-attributes.js', {
    include: '**/attribute-target.js'
  });

  expect(output[0].code).toContain('__variableDynamicImportRuntime0__');
  expect(output[0].code).toContain(`case './module-dir-a/module-a-1.js'`);
  expect(output[0].code).toContain(`case './module-dir-a/module-a-2.js'`);
});

test("doesn't throw if no files in dir when option isn't set", async () => {
  await expect(buildFixture('fixture-no-files.js')).resolves.toBeDefined();
});

test('throws if no files in dir when `errorWhenNoFilesFound` is set', async () => {
  const error = await buildFixture('fixture-no-files.js', {
    errorWhenNoFilesFound: true
  }).catch((thrown) => thrown);
  expect(error.message).toEqual(
    `No files found in ./module-dir-c/*.js when trying to dynamically load concatted string from ${require.resolve(
      './fixtures/fixture-no-files.js'
    )}`
  );
  expect(error.plugin).toBe(PLUGIN_NAME);
  expect(error.pluginCode).toBe('NO_FILES_FOUND');
});

test('warns if no files in dir when `errorWhenNoFilesFound` and `warnOnError` are both set', async () => {
  const warnings = [];
  const bundle = await rollup({
    input: 'fixture-no-files.js',
    onwarn: (warning) => warnings.push(warning),
    plugins: [dynamicImportVars({ errorWhenNoFilesFound: true, warnOnError: true })]
  });
  await bundle.close();
  expect(warnings).toHaveLength(1);
  expect(warnings[0].message).toEqual(
    `[plugin ${PLUGIN_NAME}] fixture-no-files.js: No files found in ./module-dir-c/*.js when trying to dynamically load concatted string from ${require.resolve(
      './fixtures/fixture-no-files.js'
    )}`
  );
  expect(warnings[0].pluginCode).toBe('NO_FILES_FOUND');
});

test('reports the rawId when a glob does not resolve any files', async () => {
  const rawId = require.resolve('./fixtures/fixture-no-files.js');
  const error = await buildFixture(
    'virtual-entry.js',
    { errorWhenNoFilesFound: true, include: '**/fixture-no-files.js' },
    {
      before: [
        virtualModules({
          'virtual-entry.js': `import ${JSON.stringify(rawId)} with { type: 'json' };`
        })
      ]
    }
  ).catch((thrown) => thrown);
  expect(error.message).toContain(`from ${rawId}`);
  expect(error.message).not.toContain('attributes=');
});

test('does not process virtual modules', async () => {
  const { output } = await buildFixture(
    'virtual-entry.js',
    {},
    {
      before: [
        virtualModules({
          'virtual-entry.js': 'export const load = (name) => import(`./dir/${name}.js`);'
        })
      ]
    }
  );
  expect(output[0].code).toContain('import(`./dir/${name}.js`)');
  expect(output[0].code).not.toContain('__variableDynamicImportRuntime');
});

test('resolves matching files through the file system of the build', async () => {
  const generatedModule = path.join(__dirname, 'fixtures', 'module-dir-a', 'aaa-generated.js');
  const generatedDirectory = path.dirname(generatedModule);
  const isGeneratedModule = (filePath) => path.resolve(filePath) === generatedModule;
  const isGeneratedDirectory = (directory) => path.resolve(directory) === generatedDirectory;
  const readDirectories = [];
  let injectedEntries = 0;
  const fileSystem = {
    ...nodeFileSystem,
    lstat: async (filePath) =>
      isGeneratedModule(filePath) ? createFileStats() : nodeFileSystem.lstat(filePath),
    readFile: async (filePath, options) => {
      const encoding = typeof options === 'string' ? options : options?.encoding;
      if (isGeneratedModule(filePath)) {
        return encoding
          ? 'export const generated = true;'
          : Buffer.from('export const generated = true;');
      }
      return nodeFileSystem.readFile(filePath, options);
    },
    readdir: async (directory, options) => {
      readDirectories.push(directory);
      const entries = await nodeFileSystem.readdir(directory, { withFileTypes: true });
      if (!isGeneratedDirectory(directory)) {
        return options?.withFileTypes ? entries : entries.map((entry) => entry.name);
      }
      injectedEntries += 1;
      const allEntries = [
        ...entries,
        createDirectoryEntry('aaa-generated.js', 'file', { symlink: true })
      ];
      return options?.withFileTypes ? allEntries : allEntries.map((entry) => entry.name);
    },
    realpath: async (filePath) =>
      isGeneratedModule(filePath) ? filePath : nodeFileSystem.realpath(filePath),
    stat: async (filePath) =>
      isGeneratedModule(filePath) ? createFileStats() : nodeFileSystem.stat(filePath)
  };

  const bundle = await rollup({
    fs: fileSystem,
    input: 'fixture-single-dir.js',
    plugins: [dynamicImportVars()]
  });
  const { output } = await bundle.generate({ format: 'es' });
  await bundle.close();
  const transformedCode = output.find(
    (chunk) => chunk.facadeModuleId === require.resolve('./fixtures/fixture-single-dir.js')
  ).code;

  expect(readDirectories.map((directory) => path.resolve(directory))).toContain(generatedDirectory);
  expect(injectedEntries).toBeGreaterThan(0);
  expect(transformedCode).toContain(`case './module-dir-a/aaa-generated.js'`);
  expect(transformedCode.indexOf(`case './module-dir-a/aaa-generated.js'`)).toBeLessThan(
    transformedCode.indexOf(`case './module-dir-a/module-a-1.js'`)
  );
});

test('maps the transformed code back to the original lines', async () => {
  const rawId = require.resolve('./fixtures/fixture-single-dir.js');
  let transformedCode;
  let combinedMap;
  const bundle = await rollup({
    input: 'fixture-single-dir.js',
    plugins: [
      dynamicImportVars(),
      {
        name: 'capture-sourcemap',
        transform(code, id) {
          if (id === rawId) {
            transformedCode = code;
            combinedMap = this.getCombinedSourcemap();
          }
          return null;
        }
      }
    ]
  });
  await bundle.generate({ format: 'es' });
  await bundle.close();

  expect(
    originalLineOf(combinedMap, lineOf(transformedCode, 'return __variableDynamicImportRuntime0__'))
  ).toBe(2);
  expect(combinedMap.sources).toEqual([rawId]);
});

test('warns about invalid variable imports when `warnOnError` is set', async () => {
  const warnings = [];
  const bundle = await rollup({
    input: 'fixture-extensionless.js',
    onwarn: (warning) => warnings.push(warning),
    plugins: [dynamicImportVars({ warnOnError: true })]
  });
  const { output } = await bundle.generate({ format: 'es' });
  await bundle.close();

  expect(warnings).toHaveLength(1);
  expect(warnings[0].message).toContain('A file extension must be included');
  expect(warnings[0].pluginCode).toBe('INVALID_DYNAMIC_IMPORT');
  expect(output[0].code).toContain('import(`./module-dir-a/${name}`)');
});
