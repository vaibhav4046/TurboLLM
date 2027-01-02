// A page on another origin that uses the official SDKs (`dangerouslyAllowBrowser`): the browser sends the preflight first,
// and blocks the request unless every header the SDK adds is allowed.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createOneModelApp } from './test-support/v1-app'

const MODEL = 'qwen3-8b|Q4_K_M|5027783488'
const STAINLESS = 'x-stainless-arch,x-stainless-lang,x-stainless-os,x-stainless-package-version,x-stainless-retry-count,x-stainless-runtime,x-stainless-runtime-version,x-stainless-timeout'
const SDK_HEADERS = {
  '/v1/chat/completions': `authorization,content-type,${STAINLESS}`,
  '/v1/messages': `anthropic-dangerous-direct-browser-access,anthropic-version,content-type,x-api-key,${STAINLESS}`,
}

const preflight = (path: string, asked: string) => createOneModelApp('http://127.0.0.1:9', { key: MODEL, name: 'Qwen3 8B' }).fromThisMachine(
  { path, method: 'OPTIONS' },
  { Origin: 'http://127.0.0.1:5181', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': asked },
)

for (const [path, asked] of Object.entries(SDK_HEADERS)) {
  test(`${path}: a preflight from another origin allows every header the SDK sends`, async () => {
    const res = await preflight(path, asked)
    assert.equal(res.headers.get('access-control-allow-origin'), '*')
    const allowed = (res.headers.get('access-control-allow-headers') ?? '').toLowerCase().split(/\s*,\s*/)
    assert.deepEqual(asked.split(',').filter((header) => !allowed.includes(header)), [])
  })
}

test('only /v1 is this open: /api allows no other origin', async () => {
  const res = await preflight('/api/v1/conversations', 'content-type')
  assert.equal(res.headers.get('access-control-allow-origin'), null)
  assert.equal(res.headers.get('access-control-allow-headers'), null)
})
