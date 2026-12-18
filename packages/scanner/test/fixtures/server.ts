import type { ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createServer, request, type Server } from 'node:http';
import { Duplex, PassThrough } from 'node:stream';
import { text } from 'node:stream/consumers';
import type { TestContext } from 'node:test';

// Some test sandboxes forbid even loopback listeners. In that case connect
// the same Node HTTP server and client with streams, without opening a port.
const memory = new Map<string, Server>();

export const testFetch: typeof fetch = async (input, opts) => {
  if (!memory.size) return fetch(input, opts);
  const url = new URL(String(input));
  const server = memory.get(url.origin);
  if (!server) throw new Error('Unexpected test destination');
  const req = request(url, {
    method: opts?.method,
    headers: Object.fromEntries(new Headers(opts?.headers)),
    createConnection() {
      const up = new PassThrough();
      const down = new PassThrough();
      server.emit('connection', Duplex.from({ readable: up, writable: down }));
      return Duplex.from({ readable: down, writable: up });
    },
  });
  const response = once(req, 'response');
  req.end(opts?.body);
  const [res] = await response;
  const body = await text(res);
  if (res.headers.location && opts?.redirect !== 'manual') return testFetch(res.headers.location, opts);
  return new Response(body, { status: res.statusCode });
};

// Only the isolated CLI test process needs a bridge to the in-memory server.
export function bridge(child: ChildProcess) {
  child.on('message', async message => {
    const { url, options } = message as { url: string; options: RequestInit };
    const response = await testFetch(url, options);
    child.send({ status: response.status, body: await response.text() });
  });
}

export function preload() {
  return memory.size ? ['--import', './test/fixtures/bridge.mjs'] : [];
}

export async function localSite(t: TestContext) {
  const requests: { method?: string; path?: string; contentType?: string; body: string }[] = [];
  const reply = { status: 201, body: '', location: '' };
  const server = createServer(async (req, res) => {
    const body = await text(req);
    requests.push({ method: req.method, path: req.url, contentType: req.headers['content-type'], body });
    if (reply.location) res.setHeader('location', reply.location);
    res.writeHead(reply.status, { 'content-type': 'application/json' });
    res.end(reply.body);
  });
  let site: string;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No server address');
    site = 'http://127.0.0.1:' + address.port;
    t.after(() => {
      server.close();
      server.closeAllConnections();
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EPERM') throw error;
    site = 'http://memory-' + memory.size + '.test';
    memory.set(site, server);
    t.after(() => { memory.delete(site); });
  }
  const url = site + '/r/test-id';
  reply.body = JSON.stringify({ id: 'test-id', url });
  return { site, url, requests, reply };
}
