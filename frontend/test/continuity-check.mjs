// Offline evidence for one disposable writer drill. Never returns permission
// to deploy. Times must be monotonic milliseconds from a single observer.
import assert from 'node:assert/strict'

export function recoveryWindow(samples) {
  assert.ok(Array.isArray(samples) && samples.length >= 3, 'Insufficient observations')
  let prior = -1
  let lastGood
  let failures = 0
  let gap = 0
  let interrupted = false
  for (const { at, ok } of samples) {
    assert.ok(Number.isSafeInteger(at) && at >= 0 && at >= prior && typeof ok === 'boolean')
    prior = at
    if (!ok) {
      assert.ok(lastGood !== undefined, 'No baseline')
      failures++
      interrupted = true
    } else {
      if (lastGood !== undefined) gap = Math.max(gap, at - lastGood)
      lastGood = at
      interrupted = false
    }
  }
  assert.ok(failures > 0 && !interrupted, 'Need an interruption followed by recovery')
  return { failures, longestGapMs: gap, withinTarget: gap <= 900_000 }
}

function unique(map, key, item) {
  assert.ok(!map.has(key), 'Duplicate evidence')
  map.set(key, item)
}

// Reconcile every client-side acknowledgment to a final writer receipt.
export function reconcileMeter(expected, receipts, counters) {
  const wanted = new Map()
  for (const { id, account, outcome } of expected) {
    assert.ok(validId(id) && validId(account) && [200, 503].includes(outcome))
    unique(wanted, id, { account, outcome })
  }
  assert.ok(wanted.size > 0, 'Empty journal')
  const totals = new Map()
  let charged = 0
  for (const row of receipts) {
    const item = wanted.get(row.id)
    assert.ok(item && item.account === row.account && item.outcome === row.outcome &&
      row.operation === 'graphql' && row.marked === true &&
      row.charged === (row.outcome === 200), 'Unexpected or changed settlement')
    wanted.delete(row.id)
    const delta = row.charged ? 1 : 0
    charged += delta
    totals.set(row.account, (totals.get(row.account) ?? 0) + delta)
  }
  assert.equal(wanted.size, 0, 'Missing acknowledgment')
  for (const { account, used } of counters) {
    assert.ok(totals.has(account) && totals.get(account) === used, 'Usage drift')
    totals.delete(account)
  }
  assert.equal(totals.size, 0, 'Missing usage')
  return { requests: receipts.length, charged, refunded: receipts.length - charged }
}

function validId(value) {
  return typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
}
