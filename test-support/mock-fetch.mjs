// Preloaded in the server subprocess. Never contact the network, even on unexpected URLs.
const calls = [];
globalThis.fetch = async (url, options = {}) => {
  const call = { url: String(url), method: options.method, redirect: options.redirect };
  calls.push(call);
  if (options.body) call.body = JSON.parse(options.body);

  if (call.url === 'https://upload.invalid/image') {
    return Response.json({ success: true, data: { link: 'https://images.invalid/uploaded.png' } });
  }
  if (call.url === 'https://upload.invalid/failure') {
    return new Response(null, { status: 500 });
  }
  if (call.url === 'https://webhook.invalid/notify') {
    // Each webhook echoes the requests made during this notification.
    return Response.json(calls.splice(0));
  }
  throw new Error('Unexpected fetch');
};
