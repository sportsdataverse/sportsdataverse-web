import dns from 'dns';
import { measureDb, monitorPool } from './dbTiming.ts';
import { MongoClient, ServerApiVersion, type Db } from 'mongodb';

const MONGODB_URI = process.env.MONGODB_URI || ''
const MONGODB_DB = process.env.DB_NAME || ''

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

// The in-flight connect is cached, not just the finished client: concurrent
// cold-start requests share one MongoClient instead of each opening a pool.
// A failed connect clears the cache so the next request retries.
let connecting: Promise<{ client: MongoClient; db: Db }> | null = null

export async function connectToDatabase() {
  connecting ??= (async () => {
    const client = new MongoClient(MONGODB_URI, {
      serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
      },
    })
    monitorPool(client)
    await measureDb("client.connect", () => client.connect())
    return { client, db: client.db(MONGODB_DB) }
  })().catch((e) => {
    connecting = null
    throw e
  })
  return connecting
}
