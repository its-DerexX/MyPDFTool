const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const tslibESModule = path.resolve(__dirname, 'node_modules', 'tslib', 'tslib.es6.js');

// pdf-lib imports tslib by package name. Metro's web resolver selects
// tslib/modules/index.js, whose CommonJS default import is not interoperable
// with Metro. Resolve it directly to tslib's named-export ES module instead.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'tslib') {
    return { filePath: tslibESModule, type: 'sourceFile' };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
