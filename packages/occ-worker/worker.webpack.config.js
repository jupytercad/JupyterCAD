const path = require('path');
const rules = [
  {
    test: /\.ts$/,
    loader: 'ts-loader',
    options: {
      configFile: path.resolve('./tsconfig.json')
    }
  },
  { test: /\.js$/, loader: 'source-map-loader' },
  { test: /\.css$/, use: ['style-loader', 'css-loader'] },
  {
    test: /\.wasm$/,
    type: 'javascript/auto',
    loader: 'file-loader',
    options: {
      // JupyterLab serves static assets as immutable, so the URL must change with the content.
      name: '[name].[sha256:contenthash:hex:16].[ext]'
    }
  }
];

const resolve = {
  fallback: {
    fs: false,
    child_process: false,
    crypto: false,
    path: false
  },
  extensions: ['.ts', '.js']
};

module.exports = [
  {
    entry: './src/worker.ts',
    output: {
      filename: 'worker.js',
      path: path.resolve(__dirname, 'lib')
    },
    module: {
      rules
    },
    // devtool: 'source-map',
    resolve
  }
];
