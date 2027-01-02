import assert from 'node:assert/strict'
import { checkWriter } from './private-latency.mjs'

// One synthetic operation only. Hold the original request ID across lost
// acknowledgments. Never retry the upstream work or infer success from 409.
export async function settleFixture(pool, digest, requestId, outcome) {
  assert.equal(typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest), true)
  assert.equal(typeof requestId === 'string' &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(requestId), true)
  assert.ok(outcome === 200 || outcome === 503)
  const client = await pool.connect()
  let discard = true
  try {
    await checkWriter(client, 'sdv_access_client')
    const { rows } = await client.query(
      'select sdv_access.fixture_receipt($1,$2,$3) as verdict',
      [digest, requestId, outcome],
    )
    const verdict = rows[0]?.verdict
    assert.ok(rows.length === 1 && [
      'settled', 'confirmed', 'limited', 'conflict', 'pending', 'denied',
    ].includes(verdict), 'Unrecognized receipt')
    discard = false
    return verdict
  } finally {
    client.release(discard)
  }
}
