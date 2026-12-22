import * as babel from '@babel/core';

import bundledHelpersPlugin from './bundledHelpersPlugin.js';
import preflightCheck from './preflightCheck.js';
import { BUNDLED } from './constants.js';
import { addBabelPlugin } from './utils.js';

// showIgnoredFiles has become available in @babel/core@7.12.0
const [major, minor] = babel.version.split('.').map(Number);
const canShowIgnoredFiles = major > 7 || (major === 7 && minor >= 12);

export default async function transformCode({
  inputCode,
  babelOptions,
  overrides,
  customOptions,
  error,
  skipPreflightCheck,
  babelHelpers,
  addWatchFile
}) {
  // loadPartialConfigAsync has become available in @babel/core@7.8.0
  const config = await (babel.loadPartialConfigAsync || babel.loadPartialConfig)(
    addWatchFile && canShowIgnoredFiles ? { ...babelOptions, showIgnoredFiles: true } : babelOptions
  );

  // Transform the file again when a Babel config file that applies to it changes
  if (addWatchFile && config?.files) {
    for (const file of config.files) {
      addWatchFile(file);
    }
  }

  // file is ignored by babel
  if (!config || config.fileHandling === 'ignored') {
    return null;
  }

  let transformOptions = !overrides?.config
    ? config.options
    : await overrides.config(config, {
        code: inputCode,
        customOptions
      });

  if (!skipPreflightCheck) {
    await preflightCheck(error, babelHelpers, transformOptions);
  }

  transformOptions =
    babelHelpers === BUNDLED
      ? addBabelPlugin(transformOptions, bundledHelpersPlugin)
      : transformOptions;

  if (!overrides?.result) {
    const { code, map } = await babel.transformAsync(inputCode, transformOptions);
    return {
      code,
      map
    };
  }

  const result = await babel.transformAsync(inputCode, transformOptions);
  const { code, map } = await overrides.result(result, {
    code: inputCode,
    customOptions,
    config,
    transformOptions
  });
  return {
    code,
    map
  };
}
