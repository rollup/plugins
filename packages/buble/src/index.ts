import { transform } from 'buble';
import type { Plugin } from 'rollup';
import { createFilter } from '@rollup/pluginutils';

import type { RollupBubleOptions } from '../types';

export default function buble(options: RollupBubleOptions = {}): Plugin {
  const filter = createFilter(options.include, options.exclude);
  const bubleOptions = { ...options, transforms: { ...options.transforms, modules: false } };

  return {
    name: 'buble',

    transform(code, id, transformOptions?: { rawId?: string }) {
      const rawId = (transformOptions && transformOptions.rawId) || id;

      if (!filter(id)) return null;

      try {
        return transform(code, bubleOptions);
      } catch (e: any) {
        e.plugin = 'buble';
        if (!e.loc) e.loc = {};
        e.loc.file = rawId;
        e.frame = e.snippet;
        throw e;
      }
    }
  };
}
