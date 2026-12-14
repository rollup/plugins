/* eslint-disable import/prefer-default-export */

import { basename, dirname, extname, relative } from 'path';

import { createFilter, makeLegalIdentifier } from '@rollup/pluginutils';

export function deconflict(scopes, globals, identifier) {
  let i = 1;
  let deconflicted = makeLegalIdentifier(identifier);
  const hasConflicts = () =>
    scopes.some((scope) => scope.contains(deconflicted)) || globals.has(deconflicted);

  while (hasConflicts()) {
    deconflicted = makeLegalIdentifier(`${identifier}_${i}`);
    i += 1;
  }

  for (const scope of scopes) {
    scope.declarations[deconflicted] = true;
  }

  return deconflicted;
}

export function getName(id) {
  const name = makeLegalIdentifier(basename(id, extname(id)));
  if (name !== 'index') {
    return name;
  }
  return makeLegalIdentifier(basename(dirname(id)));
}

export function normalizePathSlashes(path) {
  return path.replace(/\\/g, '/');
}

export const getVirtualPathForDynamicRequirePath = (path, commonDir) =>
  `/${normalizePathSlashes(relative(commonDir, path))}`;

export function capitalize(name) {
  return name[0].toUpperCase() + name.slice(1);
}

export function getNormalizedAttributes(attributes) {
  return attributes && Object.keys(attributes).length > 0 ? attributes : null;
}

export function getImportSource(id, attributes) {
  const normalizedAttributes = getNormalizedAttributes(attributes);
  return normalizedAttributes
    ? `${JSON.stringify(id)} with ${JSON.stringify(normalizedAttributes)}`
    : JSON.stringify(id);
}

export function generateAttributedId(rawId, attributes) {
  const normalizedAttributes = getNormalizedAttributes(attributes);
  if (!normalizedAttributes) {
    return rawId;
  }
  const sortedAttributes = Object.create(null);
  for (const key of Object.keys(normalizedAttributes).sort()) {
    sortedAttributes[key] = normalizedAttributes[key];
  }
  return `${rawId}${rawId.includes('?') ? '&' : '?'}attributes=${encodeURIComponent(
    JSON.stringify(sortedAttributes)
  )}`;
}

export function getStrictRequiresFilter({ strictRequires }) {
  switch (strictRequires) {
    // eslint-disable-next-line no-undefined
    case undefined:
    case true:
      return { strictRequiresFilter: () => true, detectCyclesAndConditional: false };
    case 'auto':
    case 'debug':
    case null:
      return { strictRequiresFilter: () => false, detectCyclesAndConditional: true };
    case false:
      return { strictRequiresFilter: () => false, detectCyclesAndConditional: false };
    default:
      if (typeof strictRequires === 'string' || Array.isArray(strictRequires)) {
        return {
          strictRequiresFilter: createFilter(strictRequires),
          detectCyclesAndConditional: false
        };
      }
      throw new Error('Unexpected value for "strictRequires" option.');
  }
}
