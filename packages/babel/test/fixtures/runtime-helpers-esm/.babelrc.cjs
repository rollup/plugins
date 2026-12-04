/**
 * Babel 8 removed `useESModules`: @babel/runtime picks
 * the ESM helpers through package.json#exports.
 */
module.exports = (api) => {
  api.cache.never();
  return {
    presets: ['@babel/env'],
    plugins: [
      api.version.startsWith('8.')
        ? '@babel/transform-runtime'
        : ['@babel/transform-runtime', { useESModules: true }]
    ]
  };
};
