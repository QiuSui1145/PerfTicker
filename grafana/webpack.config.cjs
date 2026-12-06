const path = require('path');
const fs = require('fs');
const CopyWebpackPlugin = require('copy-webpack-plugin');

const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'));
const today = new Date().toISOString().slice(0, 10);

module.exports = {
  entry: './src/module.ts',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'module.js',
    libraryTarget: 'amd',
    clean: true,
  },
  externals: ['react', 'react-dom', '@grafana/data', '@grafana/runtime'],
  resolve: {
    extensions: ['.ts', '.tsx', '.js'],
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        exclude: /node_modules/,
        use: [
          {
            loader: 'ts-loader',
            options: {
              compilerOptions: {
                noEmit: false,
              },
            },
          },
        ],
      },
    ],
  },
  plugins: [
    new CopyWebpackPlugin({
      patterns: [
        {
          from: 'src/plugin.json',
          to: 'plugin.json',
          transform(content) {
            return content
              .toString()
              .replace(/%VERSION%/g, pkg.version)
              .replace(/%TODAY%/g, today);
          },
        },
        { from: 'src/img/logo.svg', to: 'img/logo.svg' },
        { from: 'README.md', to: 'README.md', toType: 'file', noErrorOnMissing: true },
        { from: 'LICENSE', to: 'LICENSE', toType: 'file', noErrorOnMissing: true },
      ],
    }),
  ],
  performance: {
    hints: false,
  },
};
