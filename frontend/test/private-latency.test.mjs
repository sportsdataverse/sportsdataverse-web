import { settleFixture } from './recovery-receipt.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { bookmarkRead, meteredCall } from './private-latency.mjs'

const actor = 'fixture-' + 'a'.repeat(32)
const id = '10000000-0000-4000-a000-000000000041'
function session(answers) {
  const calls = []
  const releases = []
  const client = {
    async query(sql, params) {
      calls.push([sql, params])
      const answer = answers.shift()
      if (answer instanceof Error) throw answer
      assert.ok(answer, 'Unexpected query')
      return { rows: answer }
    },
    release(discard) { releases.push(discard) },
  }
  return { async connect() { return client }, calls, releases }
}
const allowed = [{ allowed: true }]
const read = p => bookmarkRead(p, actor, id)

test('wrong target or stale connection is discarded before any application query', async () => {
  for (const result of [[{ allowed: false }], [], new Error('connection lost')]) {
    const p = session([result])
    await assert.rejects(read(p))
    assert.equal(p.calls.length, 1)
    assert.deepEqual(p.releases, [true])
  }
})

test('commit only an exact bookmark match and use transaction-scoped identity', async () => {
  const p = session([allowed, [], [], [{ actor }], []])
  await read(p)
  assert.match(p.calls[2][0], /set_config.*true/)
  assert.deepEqual(p.calls[2][1], [actor])
  assert.equal(p.calls.at(-1)[0], 'commit')
  assert.deepEqual(p.releases, [false])
  for (const rows of [[], [{ actor: 'another' }], [{ actor }, { actor }]]) {
    const bad = session([allowed, [], [], rows])
    await assert.rejects(read(bad))
    assert.deepEqual(bad.releases, [true])
    assert.equal(bad.calls.length, 4)
  }
})

test('one synthetic charge per request, with no silent retry after an ambiguous commit', async () => {
  const run = p => meteredCall(p, 'a'.repeat(64), id)
  const good = session([allowed, [], [{ code: 200 }], [{ done: true }], []])
  await run(good)
  assert.equal(good.calls[2][1][1], good.calls[3][1][0])
  assert.deepEqual(good.releases, [false])
  for (const rows of [[[ { code: 409 } ]], [[{ code: 200 }], [{ done: false }]],
    [[{ code: 200 }], [{ done: true }], new Error('connection lost')]]) {
    const p = session([allowed, [], ...rows])
    await assert.rejects(run(p))
    assert.deepEqual(p.releases, [true])
    assert.equal(p.calls.length, rows.length + 2)
  }
})

const digest = 'c'.repeat(64)
const settle = p => settleFixture(p, digest, id, 200)
test('fixed operation binds the original request and checks current role', async () => {
  for (const verdict of ['settled','confirmed','pending','denied','limited','conflict']) {
    const p = session([allowed, [{ verdict }]])
    assert.equal(await settle(p), verdict)
    assert.equal(p.calls[0][1][1], 'sdv_access_client')
    assert.deepEqual(p.calls[1][1], [digest, id, 200])
    assert.deepEqual(p.releases, [false])
  }
})

test('rejects malformed inputs before borrowing a session', async () => {
  const p = session([])
  await assert.rejects(settleFixture(p, digest, id, 201))
  await assert.rejects(settleFixture(p, digest, '', 200))
  await assert.rejects(settleFixture(p, [digest], id, 200))
  assert.equal(p.calls.length, 0)
})

test('missing, ambiguous and interrupted outcomes discard the connection', async () => {
  for (const reply of [[], [{ verdict: 'unknown' }], new Error('disconnect')]) {
    const p = session([allowed, reply])
    await assert.rejects(settle(p))
    assert.deepEqual(p.releases, [true])
    assert.equal(p.calls.length, 2)
  }
})
test('recovery rejects the wrong writer before modifying data', async () => {
  const p = session([[{ allowed: false }]])
  await assert.rejects(settle(p))
  assert.equal(p.calls.length, 1)
  assert.deepEqual(p.releases, [true])
})
