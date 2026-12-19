import type { DataToEsm } from '../types';

import makeLegalIdentifier from './makeLegalIdentifier';

export type Indent = string | null | undefined;

function stringify(obj: unknown): string {
  return (JSON.stringify(obj) || 'undefined').replace(
    /[\u2028\u2029]/g,
    (char) => `\\u${`000${char.charCodeAt(0).toString(16)}`.slice(-4)}`
  );
}

// A plain `__proto__: value` entry in an object literal sets the prototype instead of
// creating an own property, so the key has to be computed to keep JSON data intact.
function propertyKey(key: string): string {
  if (key === '__proto__') return '["__proto__"]';
  return makeLegalIdentifier(key) === key ? key : stringify(key);
}

function serializeArray<T>(arr: T[], indent: Indent, baseIndent: string): string {
  let output = '[';
  const separator = indent ? `\n${baseIndent}${indent}` : '';
  for (let i = 0; i < arr.length; i++) {
    const key = arr[i];
    output += `${i > 0 ? ',' : ''}${separator}${serialize(key, indent, baseIndent + indent)}`;
  }
  return `${output}${indent ? `\n${baseIndent}` : ''}]`;
}

function serializeObject(obj: object, indent: Indent, baseIndent: string): string {
  let output = '{';
  const separator = indent ? `\n${baseIndent}${indent}` : '';
  const entries = Object.entries(obj);
  for (let i = 0; i < entries.length; i++) {
    const [key, value] = entries[i];
    output += `${i > 0 ? ',' : ''}${separator}${propertyKey(key)}:${indent ? ' ' : ''}${serialize(
      value,
      indent,
      baseIndent + indent
    )}`;
  }
  return `${output}${indent ? `\n${baseIndent}` : ''}}`;
}

function serialize(obj: unknown, indent: Indent, baseIndent: string): string {
  if (typeof obj === 'object' && obj !== null) {
    if (Array.isArray(obj)) return serializeArray(obj, indent, baseIndent);
    if (obj instanceof Date) return `new Date(${obj.getTime()})`;
    if (obj instanceof RegExp) return obj.toString();
    return serializeObject(obj, indent, baseIndent);
  }
  if (typeof obj === 'number') {
    if (obj === Infinity) return 'Infinity';
    if (obj === -Infinity) return '-Infinity';
    if (obj === 0) return 1 / obj === Infinity ? '0' : '-0';
    if (obj !== obj) return 'NaN'; // eslint-disable-line no-self-compare
  }
  if (typeof obj === 'symbol') {
    const key = Symbol.keyFor(obj);
    // eslint-disable-next-line no-undefined
    if (key !== undefined) return `Symbol.for(${stringify(key)})`;
  }
  if (typeof obj === 'bigint') return `${obj}n`;
  return stringify(obj);
}

// isWellFormed exists from Node.js 20
const hasStringIsWellFormed = 'isWellFormed' in String.prototype;

function isWellFormedString(input: string): boolean {
  // @ts-expect-error String::isWellFormed exists from ES2024. tsconfig lib is set to ES6
  if (hasStringIsWellFormed) return input.isWellFormed();

  // https://github.com/tc39/proposal-is-usv-string/blob/main/README.md#algorithm
  return !/\p{Surrogate}/u.test(input);
}

// Matches the ECMAScript `IdentifierName` grammar, which (unlike a binding
// identifier) also accepts reserved words such as `switch`/`await`. Such names
// can be re-exported with the `export { _x as switch }` form, valid since ES2015.
const identifierNameRE = /^[$_\p{ID_Start}][$\u200c\u200d\p{ID_Continue}]*$/u;

const dataToEsm: DataToEsm = function dataToEsm(data, options = {}) {
  const t = options.compact ? '' : 'indent' in options ? options.indent : '\t';
  const _ = options.compact ? '' : ' ';
  const n = options.compact ? '' : '\n';
  const declarationType = options.preferConst ? 'const' : 'var';

  if (
    options.namedExports === false ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    data instanceof Date ||
    data instanceof RegExp ||
    data === null
  ) {
    const code = serialize(data, options.compact ? null : t, '');
    const magic = _ || (/^[{[\-\/]/.test(code) ? '' : ' '); // eslint-disable-line no-useless-escape
    return `export default${magic}${code};`;
  }

  let maxUnderbarPrefixLength = 0;
  for (const key of Object.keys(data)) {
    const underbarPrefixLength = /^(_+)/.exec(key)?.[0].length ?? 0;
    if (underbarPrefixLength > maxUnderbarPrefixLength) {
      maxUnderbarPrefixLength = underbarPrefixLength;
    }
  }

  const arbitraryNamePrefix = `${'_'.repeat(maxUnderbarPrefixLength + 1)}arbitrary`;

  let namedExportCode = '';
  const defaultExportRows = [];
  const arbitraryNameExportRows: string[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (key === makeLegalIdentifier(key)) {
      if (options.objectShorthand) defaultExportRows.push(key);
      else defaultExportRows.push(`${propertyKey(key)}:${_}${key}`);
      namedExportCode += `export ${declarationType} ${key}${_}=${_}${serialize(
        value,
        options.compact ? null : t,
        ''
      )};${n}`;
    } else {
      defaultExportRows.push(
        `${stringify(key)}:${_}${serialize(value, options.compact ? null : t, '')}`
      );
      // A `default` key is exposed only through the default export object: a
      // `... as default` re-export would clash with the trailing `export default`
      // and produce a duplicate default export (a SyntaxError).
      if (key !== 'default') {
        // A valid `IdentifierName` that is not a legal binding identifier (a
        // reserved word or global, e.g. `switch`, `await`) is re-exported with the
        // unquoted `export { _x as switch }` form, valid since ES2015. Any other
        // key needs the quoted arbitrary-namespace form (ES2022+), which remains
        // opt-in via `includeArbitraryNames`.
        const isIdentifierName = identifierNameRE.test(key);
        if (isIdentifierName || (options.includeArbitraryNames && isWellFormedString(key))) {
          const variableName = `${arbitraryNamePrefix}${arbitraryNameExportRows.length}`;
          namedExportCode += `${declarationType} ${variableName}${_}=${_}${serialize(
            value,
            options.compact ? null : t,
            ''
          )};${n}`;
          arbitraryNameExportRows.push(
            `${variableName} as ${isIdentifierName ? key : JSON.stringify(key)}`
          );
        }
      }
    }
  }

  const arbitraryExportCode =
    arbitraryNameExportRows.length > 0
      ? `export${_}{${n}${t}${arbitraryNameExportRows.join(`,${n}${t}`)}${n}};${n}`
      : '';
  const defaultExportCode = `export default${_}{${n}${t}${defaultExportRows.join(
    `,${n}${t}`
  )}${n}};${n}`;

  return `${namedExportCode}${arbitraryExportCode}${defaultExportCode}`;
};

export { dataToEsm as default };
