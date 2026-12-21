import workerpool from 'workerpool';

import transformCode from './transformCode.js';

async function transform({ watchConfigFiles, ...opts }) {
  const watchFiles = [];
  const result = await transformCode({
    ...opts,
    error: (msg) => {
      throw new Error(msg);
    },
    addWatchFile: watchConfigFiles ? (file) => watchFiles.push(file) : null
  });

  return result && watchConfigFiles ? { ...result, watchFiles } : result;
}

workerpool.worker({
  transform
});
