import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';

// A database that accepts the connection and never answers must not hold the request:
// before the deadline existed, the view POST stayed open on every post and snippet.
test('view-count calls give up when the database never answers', async () => {
  const sockets = new Set<net.Socket>();
  const server = net.createServer((s) => {
    sockets.add(s);
    s.on('error', () => {});
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  process.env.SUPABASE_URL = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}`;
  process.env.SUPABASE_KEY = 'test';
  try {
    const { addView, getViewBySlug, getAllViews } = await import('../lib/supabase.ts');
    const hung = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('still waiting after 8 s')), 8000).unref();
    });
    await Promise.race([
      hung,
      Promise.all([
        addView('a-post').then((status) => assert.equal(status, 500)),
        assert.rejects(getViewBySlug('a-post'), /View count unavailable/),
        assert.rejects(getAllViews(), /View counts unavailable/),
      ]),
    ]);
    // each read is tried once: a timed-out call is not retried
    assert.equal(sockets.size, 4);
  } finally {
    for (const s of sockets) s.destroy();
    server.close();
  }
});
