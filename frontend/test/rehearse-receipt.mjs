import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { settleFixture } from './recovery-receipt.mjs'

// Test-only fault injector. Hide a completed response from the caller and
// verify the original physical connection is discarded, without replaying SQL.
function loseResponse(pool, operation) {
  return {
    async connect() {
      const client = await pool.connect()
      return {
        async query(sql, params) {
          const reply = await client.query(sql, params)
          if (sql.includes(operation)) throw new Error('Fixture lost acknowledgment')
          return reply
        },
        release(discard) {
          client.release(discard)
          assert.equal(discard, true)
        },
      }
    },
  }
}

// Use an empty synthetic account with at least four admissions available.
// The caller must separately verify request IDs and the monthly counter.
export async function rehearseMeter(pool, digest, otherDigest) {
  assert.notEqual(digest, otherDigest)
  const charged = randomUUID()
  const refunded = randomUUID()
  for (const [id, outcome] of [[charged, 200], [refunded, 503]]) {
    await assert.rejects(
      settleFixture(loseResponse(pool, 'fixture_receipt'), digest, id, outcome),
      /Fixture lost acknowledgment/,
    )
    const retries = await Promise.all(Array.from({ length: 8 },
      () => settleFixture(pool, digest, id, outcome)))
    assert.ok(retries.every(x => x === 'confirmed'))
    assert.equal(await settleFixture(pool, otherDigest, id, outcome), 'conflict')
    const mismatch = outcome === 200 ? 503 : 200
    assert.equal(await settleFixture(pool, digest, id, mismatch), 'conflict')
  }
  const raced = randomUUID()
  const receipts = await Promise.all(Array.from({ length: 8 },
    () => settleFixture(pool, digest, raced, 200)))
  assert.equal(receipts.filter(x => x === 'settled').length, 1)
  assert.equal(receipts.filter(x => x === 'confirmed').length, 7)
  return { charged, refunded, raced }
}
