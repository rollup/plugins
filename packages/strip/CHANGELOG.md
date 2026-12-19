# @rollup/plugin-strip ChangeLog

## v3.1.0

_2026-12-10_

### Features

- strip: support modules imported with import attributes in Rollup 5 ([#2071](https://github.com/rollup/plugins/issues/2071))

## v3.0.4

_2023-10-15_

### Bugfixes

- fix: bump magic-string version [#1596](https://github.com/rollup/plugins/pull/1596)

## v3.0.3

_2023-10-05_

### Bugfixes

- fix: ensure rollup 4 compatibility [#1595](https://github.com/rollup/plugins/pull/1595)

## v3.0.2

_2022-12-17_

### Bugfixes

- fix: update magic-string [#1373](https://github.com/rollup/plugins/pull/1373)

## v3.0.1

_2022-10-21_

### Updates

- chore: update rollup dependencies ([3038271](https://github.com/rollup/plugins/commit/303827191ede6b2e4eade96c6968ed16a587683f))

## v3.0.0

_2022-10-10_

### Breaking Changes

- fix: prepare for Rollup 3 [#1284](https://github.com/rollup/plugins/pull/1284)

## v2.1.0

_2021-07-26_

### Features

- feat: add typings (#898)

## v2.0.1

_2021-05-07_

### Updates

- chore: update dependencies (7ff3d0c)

## v2.0.0

_2020-07-12_

### Breaking Changes

- feat!: support specifying both functions and labels (#471)

### Updates

- docs: update README (#458)

## v1.3.3

_2020-05-11_

### Updates

- chore: rollup v2 peerDep. (dupe for pub) (628f8c7)

## v1.3.2

_2020-02-01_

### Updates

- chore: update dependencies (059d1f2)

## 1.2.2

- Fix object destructuring assignments with default values ([#17](https://github.com/rollup/@rollup/plugin-strip/pull/17))
- update `rollup-pluginutils` ([#22](https://github.com/rollup/@rollup/plugin-strip/pull/22))

## 1.2.1

- Update dependencies

## 1.2.0

- Use `this.parse` instead of `acorn.parse`
- Make code removal more conservative ([#9](https://github.com/rollup/@rollup/plugin-strip/pull/9))

## 1.1.1

- Return a `name`

## 1.1.0

- Remove methods of `this` and `super` ([#3](https://github.com/rollup/@rollup/plugin-strip/issues/3))

## 1.0.3

- Fix build

## 1.0.2

- Default to adding sourcemap locations

## 1.0.1

- Skip removed call expressions from further AST traversal

## 1.0.0

- Initial release
