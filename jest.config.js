const babelPreset = require.resolve('babel-preset-expo', { paths: [require.resolve('expo/package.json')] });

/** Rules, storage and sync are plain TypeScript, so they run in Node. Screens are checked in a browser: see e2e/. */
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/**/*.test.ts'],
  transform: { '\\.[jt]sx?$': ['babel-jest', { presets: [babelPreset] }] },
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1', '^three$': '<rootDir>/node_modules/three/build/three.core.js' },
  // three is written as ES modules only. Mo's maths needs just its core.
  transformIgnorePatterns: ['/node_modules/(?!three/)'],
};
