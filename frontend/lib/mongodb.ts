import { createHash } from 'node:crypto';
import { mongoPoolOptions } from './mongoPoolOptions.ts';
import { atlasBinding } from './atlasBinding.ts';
import dns from 'dns';
import { measureDb, monitorPool } from './dbTiming.ts';
import { MongoClient, ServerApiVersion, type Db } from 'mongodb';

const { uri: MONGODB_URI, db: MONGODB_DB, isolated } = atlasBinding(process.env)

// `mongodb+srv://` requires a DNS SRV lookup, which Node performs with its
// bundled resolver (c-ares) rather than the OS resolver. On some Windows / VPN
// setups c-ares can't read the system DNS servers and falls back to
// 127.0.0.1:53, producing `querySrv ECONNREFUSED _mongodb._tcp.<host>`. Setting
// MONGODB_DNS_SERVERS (e.g. "1.1.1.1,8.8.8.8") points c-ares at a reachable
// resolver. No-op when unset, so hosted environments (Vercel) are unaffected.
const DNS_SERVERS = process.env.MONGODB_DNS_SERVERS
if (DNS_SERVERS) {
  const servers = DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean)
  if (servers.length) dns.setServers(servers)
}

// check the MongoDB URI
if (!MONGODB_URI) {
  throw new Error('Define the MONGODB_URI environmental variable')
}

// check the MongoDB DB
if (!MONGODB_DB) {
  throw new Error('Define the MONGODB_DB environmental variable')
}

// Route bundles can evaluate this module independently in the same runtime.
// Cache in-flight work across bundles without putting the URI in a cache key.
type Connection = { client: MongoClient; db: Db }
const cacheKey = Symbol.for('sportsdataverse.web.mongo.v1')
const runtime = globalThis as typeof globalThis & { [cacheKey]?: Map<string, Promise<Connection>> }
const connections = runtime[cacheKey] ??= new Map<string, Promise<Connection>>()
const limits = mongoPoolOptions(MONGODB_URI, isolated ? '2' : process.env.MONGODB_MAX_POOL_SIZE)
const identity = createHash('sha256')
  .update(JSON.stringify([MONGODB_URI, MONGODB_DB, limits]))
  .digest('hex')

async function openConnection(): Promise<Connection> {
  const client = new MongoClient(MONGODB_URI, {
    ...limits,
    serverApi: {
      version: ServerApiVersion.v1,
      strict: true,
      deprecationErrors: true,
    },
  })
  try {
    monitorPool(client)
    await measureDb("client.connect", () => client.connect())
    return { client, db: client.db(MONGODB_DB) }
  } catch (error) {
    // Release partially initialized resources before admitting another attempt.
    await client.close().catch(() => {})
    throw error
  }
}

export function connectToDatabase(): Promise<Connection> {
  const current = connections.get(identity)
  if (current) return current
  const pending = openConnection().catch(error => {
    connections.delete(identity)
    throw error
  })
  connections.set(identity, pending)
  return pending
}
