const path = require('path');
const assert = require('assert');

const { VERSION } = require('rollup');

const [rollupMajor] = VERSION.split('.').map(Number);

const ID_MAIN = path.join(__dirname, 'main.js');

const getLastPathFragment = (pathString) => pathString && pathString.split(/[\\/]/).slice(-1)[0];

const resolveIdArgs = [];

module.exports = {
  description: 'passes on isEntry and custom options when resolving via other plugins',
  options: {
    plugins: [
      {
        async buildStart() {
          await this.resolve('./other.js', ID_MAIN, {
            skipSelf: false,
            isEntry: true,
            custom: { test: 42 }
          });
        },
        buildEnd() {
          const resolveIdOptions = (custom) => ({
            attributes: rollupMajor < 4 ? undefined : {},
            custom,
            isEntry: true
          });

          assert.deepStrictEqual(resolveIdArgs, [
            ['other.js', 'main.js', resolveIdOptions({ test: 42 })],
            ['main.js', void 0, resolveIdOptions({})]
          ]);
        },
        resolveId(source, importer, { attributes, custom, isEntry }) {
          resolveIdArgs.push([
            getLastPathFragment(source),
            getLastPathFragment(importer),
            { attributes, custom, isEntry }
          ]);
        }
      }
    ]
  }
};
