const { CopyRspackPlugin } = require('@rspack/core');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const occPath = [
  __dirname,
  '../',
  '../',
  'node_modules',
  '@jupytercad/opencascade',
  'lib',
  'jupytercad.opencascade.wasm'
];
const occWasmPath = path.join(...occPath);
// Keep this hash in sync with packages/occ-worker/worker.webpack.config.js.
const occWasmHash = crypto
  .createHash('sha256')
  .update(fs.readFileSync(occWasmPath))
  .digest('hex')
  .slice(0, 16);
const occWasmName = `jupytercad.opencascade.${occWasmHash}.wasm`;
const staticPath = [__dirname, 'jupytercad_core', 'labextension', 'static'];

module.exports = {
  resolve: {
    fallback: {
      fs: false,
      child_process: false,
      crypto: false
    }
  },
  plugins: [
    new CopyRspackPlugin({
      patterns: [
        {
          from: occWasmPath,
          to: path.join(...staticPath, occWasmName)
        }
      ]
    })
  ]
};
