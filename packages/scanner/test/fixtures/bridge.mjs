// The test parent hosts the HTTP server when the sandbox has no loopback.
globalThis.fetch = (url, options) => new Promise(resolve => {
  process.once('message', ({ status, body }) => resolve(new Response(body, { status })));
  process.send({ url, options });
});
