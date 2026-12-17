export type {
  DefaultIsModuleExportsOption,
  RequireReturnsDefaultOption,
  RollupCommonJSOptions
} from './index.js';

declare const commonjs: typeof import('./index.js').default;
export default commonjs;
