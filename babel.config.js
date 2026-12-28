/** Jest runs modules the old way and has no import() of its own; there it's a require, still answered later. Metro has it. */
const importForJest = ({ template }) => {
  const later = template.expression('Promise.resolve().then(() => require(FILE))');
  return {
    visitor: {
      CallExpression(path) {
        if (path.node.callee.type === 'Import') path.replaceWith(later({ FILE: path.node.arguments[0] }));
      },
    },
  };
};

module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      [
        'module-resolver',
        {
          root: ['./src'],
          alias: {
            '@': './src',
          },
          extensions: ['.ios.js', '.android.js', '.js', '.ts', '.tsx', '.json'],
        },
      ],
    ],
    env: { test: { plugins: [importForJest] } },
  };
};
