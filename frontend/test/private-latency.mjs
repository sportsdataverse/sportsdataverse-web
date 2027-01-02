// Staging-only. The caller owns a private connection pool and creates synthetic fixtures.
// No URLs, real identities or credentials are accepted from a request.
import assert from 'node:assert/strict'

export async function checkWriter(client, role) {
  assert.ok(['sdv_site_client', 'sdv_access_client'].includes(role))
  const { rows } = await client.query(
    `select current_database() = $1 and current_user = $2 and current_user = session_user
       and not (rolsuper or rolcreatedb or rolcreaterole or rolbypassrls)
       and not pg_is_in_recovery() as allowed
       from pg_roles where rolname = current_user`,
    ['sdv_synthetic_ha', role],
  )
  assert.equal(rows[0]?.allowed, true, 'Expected a synthetic writer login')
}

export async function bookmarkRead(pool, actor, id) {
  assert.match(actor, /^fixture-[0-9a-f]{32}$/)
  const client = await pool.connect()
  let discard = false
  try {
    await checkWriter(client, 'sdv_site_client')
    await client.query('begin')
    await client.query("select set_config('sdv.actor', $1, true)", [actor])
    const { rows } = await client.query(
      'select actor from sdv_site.bookmarks where id=$1', [id],
    )
    assert.ok(rows.length === 1 && rows[0].actor === actor, 'Synthetic bookmark mismatch')
    await client.query('commit')
  } catch (error) {
    // A lost transaction must never return its session to a different actor.
    discard = true
    throw error
  } finally {
    client.release(discard)
  }
}
// This measures the two database operations in one transaction. It does not
// model an upstream sports query or retry an ambiguous commit.
export async function meteredCall(pool, digest, requestId) {
  const client = await pool.connect()
  let discard = false
  try {
    await checkWriter(client, 'sdv_access_client')
    await client.query('begin')
    const admitted = await client.query(
      "select sdv_access.reserve($1,$2,'graphql',1) as code", [digest, requestId],
    )
    assert.equal(admitted.rows[0]?.code, 200, 'Synthetic admission failed')
    const settled = await client.query(
      'select sdv_access.finish($1,200) as done', [requestId],
    )
    assert.equal(settled.rows[0]?.done, true, 'Synthetic settlement failed')
    await client.query('commit')
  } catch (error) {
    discard = true
    throw error
  } finally {
    client.release(discard)
  }
}
