/**
 * Babel 8 removed `useESModules`: @babel/runtime picks
 * the ESM helpers through package.json#exports.
 */
module.exports = (api) => {
  api.cache.never();
  return {
    presets: [require('@babel/preset-env')],
    plugins: [
      api.version.startsWith('8.')
        ? require('@babel/plugin-transform-runtime')
        : [require('@babel/plugin-transform-runtime'), { useESModules: true }]
    ]
  };
};
