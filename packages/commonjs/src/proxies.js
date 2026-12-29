import { HELPERS_ID, IS_WRAPPED_COMMONJS } from './helpers';
import { capitalize, getImportSource, getName } from './utils';

export function getUnknownRequireProxy(id, attributes, requireReturnsDefault, external = false) {
  const importSource = getImportSource(id, attributes);
  if (requireReturnsDefault === true || id.endsWith('.json') || attributes?.type === 'json') {
    return `export { default } from ${importSource};`;
  }
  const name = getName(id);
  const interop = external ? ', import.meta.ROLLUP_COMMONJS_INTEROP' : '';
  const exported =
    requireReturnsDefault === 'module.exports'
      ? `import { getModuleExportsFromNamespace } from "${HELPERS_ID}"; export default /*@__PURE__*/getModuleExportsFromNamespace(${name}${interop});`
      : requireReturnsDefault === 'auto'
      ? `import { getDefaultExportFromNamespaceIfNotNamed } from "${HELPERS_ID}"; export default /*@__PURE__*/getDefaultExportFromNamespaceIfNotNamed(${name});`
      : requireReturnsDefault === 'preferred'
      ? `import { getDefaultExportFromNamespaceIfPresent } from "${HELPERS_ID}"; export default /*@__PURE__*/getDefaultExportFromNamespaceIfPresent(${name});`
      : !requireReturnsDefault
      ? `import { getAugmentedNamespace } from "${HELPERS_ID}"; export default /*@__PURE__*/getAugmentedNamespace(${name});`
      : `export default ${name};`;
  return `import * as ${name} from ${importSource}; ${exported}`;
}

export async function getStaticRequireProxy(id, attributes, requireReturnsDefault, loadModule) {
  const name = getName(id);
  const {
    meta: { commonjs: commonjsMeta }
  } = await loadModule(attributes ? { id, attributes } : { id });
  // Check the resolved namespace so that export * chains work as well.
  if (!commonjsMeta || (!commonjsMeta.isCommonJS && requireReturnsDefault === 'module.exports')) {
    return getUnknownRequireProxy(id, attributes, requireReturnsDefault);
  }
  const importSource = getImportSource(id, attributes);
  if (commonjsMeta.isCommonJS) {
    return `export { __moduleExports as default } from ${importSource};`;
  }
  if (!requireReturnsDefault) {
    return `import { getAugmentedNamespace } from "${HELPERS_ID}"; import * as ${name} from ${importSource}; export default /*@__PURE__*/getAugmentedNamespace(${name});`;
  }
  if (
    requireReturnsDefault !== true &&
    (requireReturnsDefault === 'namespace' ||
      !commonjsMeta.hasDefaultExport ||
      (requireReturnsDefault === 'auto' && commonjsMeta.hasNamedExports))
  ) {
    return `import * as ${name} from ${importSource}; export default ${name};`;
  }
  return `export { default } from ${importSource};`;
}

export function getEntryProxy(id, attributes, defaultIsModuleExports, moduleInfo) {
  const {
    meta: { commonjs: commonjsMeta },
    hasDefaultExport
  } = moduleInfo;
  const shebang = commonjsMeta?.shebang ?? '';
  if (!commonjsMeta || commonjsMeta.isCommonJS !== IS_WRAPPED_COMMONJS) {
    const importSource = getImportSource(id, attributes);
    let code = `export * from ${importSource};`;
    if (hasDefaultExport) {
      code += `export { default } from ${importSource};`;
    }
    return shebang + code;
  }
  const result = getEsImportProxy(id, attributes, defaultIsModuleExports, true);
  return {
    ...result,
    code: shebang + result.code
  };
}

export function getEsImportProxy(id, attributes, defaultIsModuleExports, moduleSideEffects) {
  const name = getName(id);
  const exportsName = `${name}Exports`;
  const requireModule = `require${capitalize(name)}`;
  let code =
    `import { getDefaultExportFromCjs } from "${HELPERS_ID}";\n` +
    `import { __require as ${requireModule} } from ${getImportSource(id, attributes)};\n` +
    `var ${exportsName} = ${moduleSideEffects ? '' : '/*@__PURE__*/ '}${requireModule}();\n` +
    `export { ${exportsName} as __moduleExports };`;
  if (defaultIsModuleExports === true) {
    code += `\nexport { ${exportsName} as default };`;
  } else if (defaultIsModuleExports === false) {
    code += `\nexport default ${exportsName}.default;`;
  } else {
    code += `\nexport default /*@__PURE__*/getDefaultExportFromCjs(${exportsName});`;
  }
  return {
    code,
    syntheticNamedExports: '__moduleExports'
  };
}

// For external Node built-ins required from wrapped CommonJS modules, we must not
// hoist an ESM import of the built-in (which would eagerly load it). Instead,
// expose a lazy `__require()` that resolves the built-in at runtime via
// `createRequire(import.meta.url)`.
export function getExternalBuiltinRequireProxy(id) {
  const stringifiedId = JSON.stringify(id);
  return (
    `import { createRequire } from 'node:module';\n` +
    `const require = createRequire(import.meta.url);\n` +
    `export function __require() { return require(${stringifiedId}); }`
  );
}
