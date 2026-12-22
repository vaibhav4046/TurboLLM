// The "Max response tokens" setting on the OpenAI pass-through. llama-server reads n_predict, then
// max_completion_tokens, then max_tokens (vLLM: max_completion_tokens, then max_tokens), so clamping
// max_tokens alone left the cap bypassed by any client that names it the current OpenAI way.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { Hono } from 'hono'
import { registerGateway } from './gateway'
import type { Deps } from '../deps'

async function sentToEngine(limit: number, fields: Record<string, unknown>): Promise<Record<string, unknown>> {
  let sent: Record<string, unknown> = {}
  const server = createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      sent = JSON.parse(raw) as Record<string, unknown>
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ choices: [{ index: 0, message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }] }))
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const target = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const config = () => ({ modelDefaults: { maxTokens: limit }, gateway: { autoSwap: false } })
  const app = new Hono()
  registerGateway(app, {
    scanner: { list: () => ({ models: [], scanning: false, lastScanAt: '' }) },
    modelRouter: { targetEntry: () => undefined, route: async () => ({ target }) },
    store: { snapshot: config, read: config },
    manager: {
      status: () => ({ state: 'running', model: { name: 'Qwen3 8B', key: 'qwen3-8b|Q4|123' } }),
      target: () => target,
      currentOpts: () => null,
      generationStart: () => {},
      generationEnd: () => {},
      recordCompletion: () => {},
      setLiveGen: () => {},
    },
    registry: { active: () => ({ kind: 'llama.cpp' }) },
    db: { recordApiUsage: () => {} },
  } as unknown as Deps)
  try {
    const res = await app.request('/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'qwen3-8b|Q4|123', messages: [{ role: 'user', content: 'hi' }], ...fields }),
    })
    await res.text()
    return sent
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
}

/** What llama-server would generate up to: the first of these it finds. */
const effective = (body: Record<string, unknown>) => body.n_predict ?? body.max_completion_tokens ?? body.max_tokens

test('max_completion_tokens above the Max response tokens setting is clamped to it', async () => {
  assert.equal(effective(await sentToEngine(512, { max_completion_tokens: 100_000 })), 512)
})

test('n_predict above the setting, or unlimited (-1), is clamped to it', async () => {
  assert.equal(effective(await sentToEngine(512, { n_predict: 100_000 })), 512)
  assert.equal(effective(await sentToEngine(512, { n_predict: -1 })), 512)
})

test('a smaller max_completion_tokens is kept, and with no setting nothing is rewritten', async () => {
  assert.equal(effective(await sentToEngine(512, { max_completion_tokens: 50 })), 50)
  const unlimited = await sentToEngine(0, { max_completion_tokens: 100_000 })
  assert.equal(unlimited.max_completion_tokens, 100_000)
  assert.equal('max_tokens' in unlimited, false)
})
