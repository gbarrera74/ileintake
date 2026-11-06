/* eslint-disable @typescript-eslint/no-require-imports */
// `server-only` is a Next.js build-time guard; outside Next it would just throw. Make it a no-op for tests.
const Module = require('module')
const original = Module._resolveFilename
Module._resolveFilename = function (request, ...rest) {
  return request === 'server-only' ? require.resolve('./server-only-stub.cjs') : original.call(this, request, ...rest)
}
