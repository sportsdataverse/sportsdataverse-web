import assert from 'node:assert/strict'
import test from 'node:test'
import { recoveryWindow, reconcileMeter } from './continuity-check.mjs'

const yes = at => ({ at, ok: true })
const no = at => ({ at, ok: false })

test('an interruption must have both a baseline and a recovery', () => {
  for (const sample of [
    [], [yes(0), yes(5), yes(9)], [no(1), yes(2), yes(3)], [yes(1), yes(2), no(3)],
    [yes(0), no(9), yes(8)], [yes(0), no(5), yes(NaN)], [yes(1), no(2), { at: 4, ok: 1 }],
  ]) assert.throws(() => recoveryWindow(sample))
})

test('the entire observed gap must fit inside fifteen minutes', () => {
  assert.deepEqual(recoveryWindow([yes(30), no(50), no(90), yes(900030)]),
    { failures: 2, longestGapMs: 900000, withinTarget: true })
  assert.equal(recoveryWindow([yes(30), no(35), yes(900031)]).withinTarget, false)
  assert.equal(recoveryWindow([yes(0), no(2), yes(4), yes(900005)]).withinTarget, false)
})

const key = n => '30000000-0000-4000-a000-' + String(n).padStart(12, '0')
const account = key(1)
const expected = [200, 503].map((outcome, i) => ({ id: key(5 + i), account, outcome }))
const rows = expected.map(x => ({ ...x, operation: 'graphql', charged: x.outcome === 200, marked: true }))
const counters = [{ account, used: 1 }]

test('require an exact receipt and balance, including refunds', () => {
  assert.deepEqual(reconcileMeter(expected, [...rows].reverse(), counters),
    { requests: 2, charged: 1, refunded: 1 })
  for (const change of [{ id: key(8) }, { account: key(8) }, { outcome: null }, { charged: true },
    { marked: false }, { operation: 'live' }]) {
    assert.throws(() => reconcileMeter(expected, [rows[0], { ...rows[1], ...change }], counters))
  }
})

test('reject duplicates, missing evidence and counter drift', () => {
  assert.throws(() => reconcileMeter([], [], []))
  assert.throws(() => reconcileMeter([...expected, expected[0]], rows, counters))
  for (const changed of [[rows[0]], [rows[1], rows[1]], [...rows, rows[1]]]) {
    assert.throws(() => reconcileMeter(expected, changed, counters))
  }
  for (const changed of [[], [...counters, ...counters], [{ account, used: 2 }]]) {
    assert.throws(() => reconcileMeter(expected, rows, changed))
  }
})
