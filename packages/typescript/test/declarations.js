import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';

import { rollup, VERSION } from 'rollup';

import json from '../../json/src';
import typescript from '..';
import { getCode } from '../../../util/test';

beforeEach(() => process.chdir(__dirname));

// eslint-disable-next-line no-console
const onwarn = (warning) => console.warn(warning.toString());

const captureThrownError = async (valueOrFactory) => {
  try {
    await (typeof valueOrFactory === 'function' ? valueOrFactory() : valueOrFactory);
  } catch (error) {
    return error;
  }

  return expect.unreachable('Expected call to throw');
};
test.sequential('supports creating declaration files', async () => {
  const bundle = await rollup({
    input: 'fixtures/basic/main.ts',
    plugins: [
      typescript({
        tsconfig: 'fixtures/basic/tsconfig.json',
        outDir: 'fixtures/basic/dist',
        declaration: true
      })
    ],
    onwarn
  });
  const output = await getCode(
    bundle,
    {
      format: 'es',
      dir: 'fixtures/basic/dist'
    },
    true
  );
  const declaration = output[1].source;
  expect(output.map((out) => out.fileName)).toEqual(['main.js', 'main.d.ts']);
  expect(declaration.includes('declare const answer = 42;'), declaration).toBe(true);
});
test.sequential('supports creating declaration files in subfolder', async () => {
  const bundle = await rollup({
    input: 'fixtures/basic/main.ts',
    plugins: [
      typescript({
        tsconfig: 'fixtures/basic/tsconfig.json',
        outDir: 'fixtures/basic/dist/types',
        declaration: true,
        declarationMap: true
      })
    ],
    onwarn
  });
  const output = await getCode(
    bundle,
    {
      format: 'es',
      dir: 'fixtures/basic/dist'
    },
    true
  );
  const declaration = output[2].source;
  expect(output.map((out) => out.fileName)).toEqual([
    'main.js',
    'types/main.d.ts.map',
    'types/main.d.ts'
  ]);
  expect(declaration.includes('declare const answer = 42;'), declaration).toBe(true);
  expect(declaration.includes('//# sourceMappingURL=main.d.ts.map'), declaration).toBe(true);
});
test.sequential('supports creating declarations with non-default rootDir', async () => {
  const bundle = await rollup({
    input: 'fixtures/declaration-root-dir/src/main.ts',
    plugins: [
      typescript({
        tsconfig: 'fixtures/declaration-root-dir/tsconfig.json'
      })
    ],
    onwarn
  });
  const output = await getCode(
    bundle,
    {
      format: 'es',
      dir: 'fixtures/declaration-root-dir/lib'
    },
    true
  );
  expect(output.map((out) => out.fileName)).toEqual(['main.js', 'main.d.ts']);
});
test.sequential('supports creating declaration files for interface only source file', async () => {
  const bundle = await rollup({
    input: 'fixtures/export-interface-only/main.ts',
    plugins: [
      typescript({
        tsconfig: 'fixtures/export-interface-only/tsconfig.json',
        declarationDir: 'fixtures/export-interface-only/dist/types',
        declaration: true,
        declarationMap: true
      })
    ],
    onwarn
  });
  const output = await getCode(
    bundle,
    {
      format: 'es',
      dir: 'fixtures/export-interface-only/dist'
    },
    true
  );
  const declaration = output[2].source;
  expect(output.map((out) => out.fileName)).toEqual([
    'main.js',
    'types/interface.d.ts.map',
    'types/interface.d.ts',
    'types/main.d.ts.map',
    'types/main.d.ts'
  ]);
  expect(declaration.includes('export interface ITest'), declaration).toBe(true);
  expect(declaration.includes('//# sourceMappingURL=interface.d.ts.map'), declaration).toBe(true);
});
test.sequential(
  'supports creating declaration files for type-only source files that are implicitly included',
  async () => {
    const bundle = await rollup({
      input: 'fixtures/implicitly-included-type-only-file/main.ts',
      plugins: [
        typescript({
          tsconfig: 'fixtures/implicitly-included-type-only-file/tsconfig.json',
          declarationDir: 'fixtures/implicitly-included-type-only-file/dist/types',
          declaration: true
        }),
        onwarn
      ]
    });
    const output = await getCode(
      bundle,
      {
        format: 'es',
        dir: 'fixtures/implicitly-included-type-only-file/dist'
      },
      true
    );
    const declaration = output[1].source;
    expect(output.map((out) => out.fileName)).toEqual(
      // 'types/should-not-be-emitted-types.d.ts' should not be emitted because 'main.ts' does not import/export from it.
      ['main.js', 'types/should-be-emitted-types.d.ts', 'types/main.d.ts']
    );
    expect(declaration.includes('export declare type MyNumber = number;'), declaration).toBe(true);
  }
);
test.sequential('supports creating declaration files in declarationDir', async () => {
  const bundle = await rollup({
    input: 'fixtures/basic/main.ts',
    plugins: [
      typescript({
        tsconfig: 'fixtures/basic/tsconfig.json',
        declarationDir: 'fixtures/basic/dist/types',
        declaration: true
      })
    ],
    onwarn
  });
  const output = await getCode(
    bundle,
    {
      format: 'es',
      dir: 'fixtures/basic/dist'
    },
    true
  );
  const declaration = output[1].source;
  expect(output.map((out) => out.fileName)).toEqual(['main.js', 'types/main.d.ts']);
  expect(declaration.includes('declare const answer = 42;'), declaration).toBe(true);
});
async function ensureOutDirWhenCreatingDeclarationFiles(compilerOptionName) {
  const bundle = await rollup({
    input: 'fixtures/basic/main.ts',
    plugins: [
      typescript({
        tsconfig: 'fixtures/basic/tsconfig.json',
        [compilerOptionName]: true
      })
    ],
    onwarn
  });
  const caughtError = await captureThrownError(() =>
    getCode(
      bundle,
      {
        format: 'es',
        dir: 'fixtures/basic/dist'
      },
      true
    )
  );
  expect(
    caughtError.message.includes(
      `'outDir' or 'declarationDir' must be specified to generate declaration files`
    ),
    `Unexpected error message: ${caughtError.message}`
  ).toBe(true);
}
test.sequential('ensures outDir is set when creating declaration files (declaration)', async () => {
  await ensureOutDirWhenCreatingDeclarationFiles('declaration');
});
test.sequential('ensures outDir is set when creating declaration files (composite)', async () => {
  await ensureOutDirWhenCreatingDeclarationFiles('composite');
});

test.sequential.each([
  [false, null, false],
  [true, null, false],
  [true, null, true],
  [true, 'data.json', false],
  [true, 'data.d.json.ts', false]
])('checks generated JSON imports (%s, %s, %s)', async (enabled, assetName, namespace) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'rollup-json-declarations-'));
  const input = path.join(root, 'main.ts');
  const tsconfig = path.join(root, 'tsconfig.json');
  const outputDir = path.join(root, 'dist');
  try {
    const clause = namespace ? '* as data' : '{ default as data }';
    await fs.writeFile(input, `export ${clause} from './data.json';`);
    if (namespace) {
      // Native JSON modules use export =, which disallows namespace re-exports.
      await fs.writeFile(
        path.join(root, 'json.d.ts'),
        "declare module '*.json' { const data: number[]; export default data; }"
      );
    }
    await fs.writeFile(path.join(root, 'data.json'), '[1, 2, 3]');
    await fs.writeFile(
      tsconfig,
      JSON.stringify({
        files: namespace ? ['main.ts', 'json.d.ts'] : ['main.ts'],
        compilerOptions: {
          rootDir: '.',
          declarationDir: 'dist/types',
          declaration: true,
          resolveJsonModule: !namespace,
          moduleResolution: 'node',
          target: 'esnext',
          allowSyntheticDefaultImports: true
        }
      })
    );
    // Rollup 2 originally accepted preserveModules only as an input option.
    const rollup2 = VERSION.startsWith('2.');
    const bundle = await rollup({
      input,
      ...(rollup2 && { preserveModules: true }),
      plugins: [
        json(),
        typescript({ tsconfig, checkJsonDeclarationImports: enabled }),
        {
          name: 'copy-json',
          generateBundle() {
            if (assetName) {
              this.emitFile({
                type: 'asset',
                fileName: `types/${assetName}`,
                source: assetName.endsWith('.json')
                  ? '[1, 2, 3]'
                  : 'declare const data: number[]; export default data;'
              });
            }
          }
        }
      ],
      onwarn
    });
    try {
      const written = bundle.write({
        dir: outputDir,
        format: 'es',
        ...(!rollup2 && { preserveModules: true })
      });
      if (enabled && !assetName) {
        const error = await captureThrownError(written);
        expect(error.pluginCode).toBe('MISSING_JSON_DECLARATION_ASSET');
        expect(error.message.replace(/^\[plugin typescript\] /, '')).toBe(
          "Generated declaration 'types/main.d.ts' imports './data.json', but the Rollup output has no JSON asset or matching declaration."
        );
      } else {
        const { output } = await written;
        expect(output.map(({ fileName }) => fileName)).toContain('data.json.js');
        const declaration = await fs.readFile(path.join(outputDir, 'types/main.d.ts'), 'utf8');
        expect(declaration).toMatch(/from ['"]\.\/data\.json['"]/);
      }
    } finally {
      await bundle.close?.();
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
