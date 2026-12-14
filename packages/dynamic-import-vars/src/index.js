import path from 'path';
import { callbackify } from 'util';

import fastGlob from 'fast-glob';

import { dynamicImportToGlob, VariableDynamicImportError } from './dynamic-import-to-glob';

const mayContainDynamicImport = /\bimport\s*(?:\(|\/)/;
const INVALID_DYNAMIC_IMPORT = 'INVALID_DYNAMIC_IMPORT';
const NO_FILES_FOUND = 'NO_FILES_FOUND';

function withPluginCode(error, pluginCode) {
  return Object.assign(error, { pluginCode });
}

function toRelativeSpecifier(matchedPath) {
  return matchedPath.startsWith('./') || matchedPath.startsWith('../')
    ? matchedPath
    : `./${matchedPath}`;
}

function createRuntimeFunction({ index, optionsSource, paths }) {
  const cases = paths
    .map(
      (dynamicPath) =>
        `    case '${dynamicPath}': return import('${dynamicPath}'${
          optionsSource ? `, ${optionsSource}` : ''
        });`
    )
    .join('\n');

  return `function __variableDynamicImportRuntime${index}__(path) {
  switch (path) {
${cases}
${`    default: return new Promise(function(resolve, reject) {
      (typeof queueMicrotask === 'function' ? queueMicrotask : setTimeout)(
        reject.bind(null, new Error("Unknown variable dynamic import: " + path))
      );
    })\n`}   }
 }\n\n`;
}

function toFastGlobStats(stats) {
  return {
    isBlockDevice: () => false,
    isCharacterDevice: () => false,
    isDirectory: () => stats.isDirectory(),
    isFIFO: () => false,
    isFile: () => stats.isFile(),
    isSocket: () => false,
    isSymbolicLink: () => false
  };
}

function createFileSystemAdapter(rollupFs) {
  return {
    lstat: callbackify(async (operationPath) =>
      toFastGlobStats(await rollupFs.lstat(operationPath))
    ),
    readdir: callbackify((operationPath, options) => rollupFs.readdir(operationPath, options)),
    stat: callbackify(async (operationPath) => toFastGlobStats(await rollupFs.stat(operationPath)))
  };
}

function dynamicImportVariables({ include, exclude, warnOnError, errorWhenNoFilesFound } = {}) {
  return {
    name: 'rollup-plugin-dynamic-import-variables',

    transform: {
      filter: {
        id: { include, exclude },
        code: mayContainDynamicImport
      },

      async handler(code, id, { rawId }) {
        const dynamicImports = [];
        let dynamicImportIndex = -1;

        const { codeEditor } = await this.parseAndWalk(
          code,
          {
            ImportExpression(node) {
              dynamicImportIndex += 1;
              const { end, options, source, start } = node;
              try {
                const glob = dynamicImportToGlob(source, code.slice(start, end));
                if (!glob) return;
                dynamicImports.push({
                  glob,
                  index: dynamicImportIndex,
                  optionsSource: options ? code.slice(options.start, options.end) : null,
                  start
                });
              } catch (error) {
                if (!(error instanceof VariableDynamicImportError)) throw error;
                dynamicImports.push({ error: withPluginCode(error, INVALID_DYNAMIC_IMPORT) });
              }
            }
          },
          { codeEditor: true }
        );

        if (dynamicImports.length === 0) {
          return null;
        }

        const directory = path.dirname(rawId);
        const fileSystem = createFileSystemAdapter(this.fs);
        const reportError = (error) => (warnOnError ? this.warn(error) : this.error(error));

        for (const dynamicImport of dynamicImports) {
          if (dynamicImport.error) {
            reportError(dynamicImport.error);
          } else {
            const { glob, index, optionsSource, start } = dynamicImport;
            // eslint-disable-next-line no-await-in-loop
            const paths = (await fastGlob(glob, { cwd: directory, fs: fileSystem }))
              .sort()
              .map(toRelativeSpecifier);

            if (errorWhenNoFilesFound && paths.length === 0) {
              reportError(
                withPluginCode(
                  new Error(
                    `No files found in ${glob} when trying to dynamically load concatted string from ${rawId}`
                  ),
                  NO_FILES_FOUND
                )
              );
            }

            codeEditor.prepend(createRuntimeFunction({ index, optionsSource, paths }));
            codeEditor.overwrite(start, start + 6, `__variableDynamicImportRuntime${index}__`);
          }
        }

        if (!codeEditor.hasChanged()) {
          return null;
        }

        return {
          code: codeEditor.toString(),
          map: codeEditor.generateMap()
        };
      }
    }
  };
}

export default dynamicImportVariables;
export { dynamicImportToGlob, VariableDynamicImportError };
