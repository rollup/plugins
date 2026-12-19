import { dataToEsm } from '../';

test('support bigint', () => {
  expect(dataToEsm({ positive: BigInt('0'), negative: BigInt('-1') })).toBe(
    'export var positive = 0n;\nexport var negative = -1n;\nexport default {\n\tpositive: positive,\n\tnegative: negative\n};\n'
  );
});

test('support symbol', () => {
  expect(dataToEsm({ normal: Symbol.for('key'), empty: Symbol.for('') })).toBe(
    'export var normal = Symbol.for("key");\nexport var empty = Symbol.for("");\nexport default {\n\tnormal: normal,\n\tempty: empty\n};\n'
  );
});

test('outputs treeshakeable data', () => {
  expect(dataToEsm({ some: 'data', another: 'data' })).toBe(
    'export var some = "data";\nexport var another = "data";\nexport default {\n\tsome: some,\n\tanother: another\n};\n'
  );
});

test('handles illegal identifiers, object shorthand, preferConst', () => {
  expect(
    dataToEsm({ '1': 'data', default: 'data' }, { objectShorthand: true, preferConst: true })
  ).toBe('export default {\n\t"1": "data",\n\t"default": "data"\n};\n');
});

test('supports non-JSON data', () => {
  const date = new Date();
  expect(dataToEsm({ inf: -Infinity, date, number: NaN, regexp: /.*/ })).toBe(
    `export var inf = -Infinity;\nexport var date = new Date(${date.getTime()});\nexport var number = NaN;\nexport var regexp = /.*/;\nexport default {\n\tinf: inf,\n\tdate: date,\n\tnumber: number,\n\tregexp: regexp\n};\n`
  );
});

test('supports a compact argument', () => {
  expect(
    dataToEsm({ some: 'data', another: 'data' }, { compact: true, objectShorthand: true })
  ).toBe('export var some="data";export var another="data";export default{some,another};');
  expect(
    dataToEsm(
      {
        some: { deep: { object: 'definition', here: 'here' } },
        else: { deep: { object: 'definition', here: 'here' } }
      },
      { compact: true, objectShorthand: false }
    )
  ).toBe(
    'export var some={deep:{object:"definition",here:"here"}};var _arbitrary0={deep:{object:"definition",here:"here"}};export{_arbitrary0 as else};export default{some:some,"else":{deep:{object:"definition",here:"here"}}};'
  );
});

test('supports nested objects', () => {
  const obj = { a: { b: 'c', d: ['e', 'f'] } };
  expect(dataToEsm({ obj })).toBe(
    'export var obj = {\n\ta: {\n\t\tb: "c",\n\t\td: [\n\t\t\t"e",\n\t\t\t"f"\n\t\t]\n\t}\n};\nexport default {\n\tobj: obj\n};\n'
  );
});

test('supports nested arrays', () => {
  const arr = ['a', 'b'];
  expect(dataToEsm({ arr })).toBe(
    'export var arr = [\n\t"a",\n\t"b"\n];\nexport default {\n\tarr: arr\n};\n'
  );
});

test('serializes null', () => {
  // `null` is a valid IdentifierName, so it is re-exported with the unquoted form.
  expect(dataToEsm({ null: null })).toBe(
    'var _arbitrary0 = null;\nexport {\n\t_arbitrary0 as null\n};\nexport default {\n\t"null": null\n};\n'
  );
});

test('supports default only', () => {
  const arr = ['a', 'b'];
  expect(dataToEsm({ arr }, { namedExports: false })).toBe(
    'export default {\n\tarr: [\n\t\t"a",\n\t\t"b"\n\t]\n};'
  );
});

test('exports default only for arrays', () => {
  const arr = ['a', 'b'];
  expect(dataToEsm(arr)).toBe('export default [\n\t"a",\n\t"b"\n];');
});

test('exports default only for null', () => {
  expect(dataToEsm(null, { compact: true })).toBe('export default null;');
});

test('exports default only for primitive values', () => {
  expect(dataToEsm('some string')).toBe('export default "some string";');
});

test('supports empty keys', () => {
  expect(dataToEsm({ a: 'x', '': 'y' })).toBe(
    'export var a = "x";\nexport default {\n\ta: a,\n\t"": "y"\n};\n'
  );
});

test('avoid U+2029 U+2029 -0 be ignored by JSON.stringify, and avoid it return non-string (undefined) before replacing', () => {
  expect(dataToEsm([-0, '\u2028\u2029', undefined, function () {}], { compact: true })).toBe(
    'export default[-0,"\\u2028\\u2029",undefined,undefined];'
  );
});

test('support arbitrary module namespace identifier names', () => {
  expect(
    dataToEsm(
      { foo: 'foo', 'foo.bar': 'foo.bar', '\udfff': 'non wellformed' },
      { namedExports: true, includeArbitraryNames: true }
    )
  ).toBe(
    'export var foo = "foo";\nvar _arbitrary0 = "foo.bar";\nexport {\n\t_arbitrary0 as "foo.bar"\n};\nexport default {\n\tfoo: foo,\n\t"foo.bar": "foo.bar",\n\t"\\udfff": "non wellformed"\n};\n'
  );
  expect(
    dataToEsm(
      { foo: 'foo', 'foo.bar': 'foo.bar', '\udfff': 'non wellformed' },
      { namedExports: true, includeArbitraryNames: true, compact: true }
    )
  ).toBe(
    'export var foo="foo";var _arbitrary0="foo.bar";export{_arbitrary0 as "foo.bar"};export default{foo:foo,"foo.bar":"foo.bar","\\udfff":"non wellformed"};'
  );
});

test('does not emit a named export for a `default` key with includeArbitraryNames', () => {
  // `export { _x as "default" }` alongside the trailing `export default {...}`
  // would be a duplicate default export (a SyntaxError), so a `default` key is
  // only reachable through the default export object.
  expect(
    dataToEsm({ default: 'a', normal: 'b' }, { namedExports: true, includeArbitraryNames: true })
  ).toBe('export var normal = "b";\nexport default {\n\t"default": "a",\n\tnormal: normal\n};\n');
});

test('exports reserved-word / global keys as ES2015-safe named exports', () => {
  // `switch` is a reserved word, `Promise` is a global — both are valid
  // IdentifierNames, so they are re-exported with the unquoted form without
  // `includeArbitraryNames`. `default` stays object-only.
  expect(
    dataToEsm(
      { switch: 'a', Promise: 'b', default: 'c', normal: 'd' },
      { namedExports: true, preferConst: true }
    )
  ).toBe(
    'const _arbitrary0 = "a";\nconst _arbitrary1 = "b";\nexport const normal = "d";\nexport {\n\t_arbitrary0 as switch,\n\t_arbitrary1 as Promise\n};\nexport default {\n\t"switch": "a",\n\t"Promise": "b",\n\t"default": "c",\n\tnormal: normal\n};\n'
  );
});

test('keeps reserved-word exports unquoted even with includeArbitraryNames', () => {
  // Reserved words use the unquoted ES2015 form; only non-identifier-name keys
  // (e.g. `foo-bar`) use the quoted ES2022 arbitrary-namespace form.
  expect(
    dataToEsm(
      { switch: 'a', 'foo-bar': 'b' },
      { namedExports: true, preferConst: true, includeArbitraryNames: true }
    )
  ).toBe(
    'const _arbitrary0 = "a";\nconst _arbitrary1 = "b";\nexport {\n\t_arbitrary0 as switch,\n\t_arbitrary1 as "foo-bar"\n};\nexport default {\n\t"switch": "a",\n\t"foo-bar": "b"\n};\n'
  );
});

test('keeps a `__proto__` key as an own property', async () => {
  // JSON.parse creates `__proto__` as an own data property, but a plain
  // `__proto__: value` entry in an object literal would set the prototype instead.
  const data = JSON.parse('{"__proto__":{"a":1},"b":{"__proto__":5}}');
  const code = dataToEsm(data);
  const { default: result } = await import(`data:text/javascript,${encodeURIComponent(code)}`);

  expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
  expect(Object.keys(result)).toEqual(['__proto__', 'b']);
  expect(Object.getOwnPropertyDescriptor(result, '__proto__')?.value).toEqual({ a: 1 });
  expect(Object.keys(result.b)).toEqual(['__proto__']);
  expect(Object.getOwnPropertyDescriptor(result.b, '__proto__')?.value).toBe(5);
});

test('keeps a `__proto__` key as an own property in compact output', () => {
  const data = JSON.parse('{"__proto__":1}');
  expect(dataToEsm(data, { compact: true })).toBe(
    'export var __proto__=1;export default{["__proto__"]:__proto__};'
  );
  expect(dataToEsm(data, { namedExports: false, compact: true })).toBe(
    'export default{["__proto__"]:1};'
  );
});
