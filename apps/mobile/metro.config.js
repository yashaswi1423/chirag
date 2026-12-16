const { getDefaultConfig } = require('expo/metro-config');

// React Native 0.88+ exports 'react-native/unstable-internals-do-not-use' natively,
// so the shim previously needed for RN 0.79 is no longer required.
module.exports = getDefaultConfig(__dirname);
