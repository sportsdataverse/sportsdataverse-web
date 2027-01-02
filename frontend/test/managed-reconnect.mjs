// Synthetic fixture only. The caller supplies dedicated, uncached pg.Client
// connections. Closing an open transaction exercises a client disconnect,
// not a server failover. No environment variables or application URLs are read.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const fixture = () => randomUUID().replaceAll('-', '')

async function using(connect, role, fn) {
  const client = await connect(role)
  try {
    const { rows } = await client.query(
      `select current_database() = $1 and current_user = $2 and session_user = current_user
              and not (rolsuper or rolcreaterole or rolcreatedb or rolbypassrls)
              and not pg_is_in_recovery() as allowed
         from pg_roles where rolname = current_user`,
      ['sdv_synthetic_ha', role],
    )
    assert.equal(rows[0]?.allowed, true, 'Expected a dedicated synthetic writer and restricted login')
    return await fn(client)
  } finally {
    await client.end()
  }
}

export async function testBookmarkReconnect(connect) {
  const actor = 'fixture-' + fixture()
  const other = 'fixture-' + fixture()
  const id = randomUUID()
  const session = (who, fn) => using(connect, 'sdv_site_client', async c => {
    await c.query('begin')
    await c.query("select set_config('sdv.actor', $1, true)", [who])
    return fn(c)
  })
  const save = async c => {
    const result = await c.query(
      `insert into sdv_site.bookmarks(id,actor,name,tag,assets,query_text)
       values ($1,$2,'trial','fixture','{}','synthetic') on conflict(id) do nothing`,
      [id, actor],
    )
    return result.rowCount
  }
  const count = async c => (await c.query(
    'select id from sdv_site.bookmarks where id=$1', [id],
  )).rowCount

  await session(actor, async c => {
    assert.equal(await save(c), 1)
    // Disconnect without commit.
  })
  await session(actor, async c => {
    assert.equal(await count(c), 0)
    assert.equal(await save(c), 1)
    await c.query('commit')
  })
  await session(other, async c => {
    assert.equal(await count(c), 0)
    const result = await c.query('delete from sdv_site.bookmarks where id=$1', [id])
    assert.equal(result.rowCount, 0)
    await c.query('commit')
  })
  await session(actor, async c => {
    assert.equal(await save(c), 0)
    assert.equal(await count(c), 1)
    await c.query('select sdv_site.erase_member()')
    await c.query('commit')
  })
  await session(actor, async c => {
    assert.equal(await count(c), 0)
    const { rows } = await c.query('select sdv_site.open_member() as active')
    assert.equal(rows[0].active, false)
    await assert.rejects(save(c), { code: 'P0001', message: 'inactive member' })
  })
}
