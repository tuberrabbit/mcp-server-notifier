import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const webhook = { type: 'generic', url: 'https://webhook.invalid/notify' };
const imageUrl = 'https://images.invalid/chart.png?version=2';
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

async function startServer(t, { uploads = false, uploadFails = false } = {}) {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), 'notifier-test-')));
  const client = new Client({ name: 'notify-test', version: '1' });
  t.after(async () => {
    await client.close();
    rmSync(cwd, { recursive: true, force: true });
  });

  const imageDir = join(cwd, 'images');
  mkdirSync(imageDir);
  const image = join(imageDir, 'chart.png');
  writeFileSync(image, png, 'base64');
  const env = { HOME: cwd };
  if (uploads) {
    env.WEBHOOK_URL = webhook.url;
    env.IMGUR_CLIENT_ID = 'test-client';
    env.IMGUR_IMAGE_DIR = imageDir;
    env.IMGUR_API_URL = uploadFails ? 'https://upload.invalid/failure' : 'https://upload.invalid/image';
  } else {
    writeFileSync(join(cwd, 'webhook-config.json'), JSON.stringify({ webhook }));
  }

  const errors = [];
  client.onerror = error => errors.push(error);
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [
      '--import', new URL('../test-support/mock-fetch.mjs', import.meta.url).href,
      fileURLToPath(new URL('../build/index.js', import.meta.url)),
    ],
    cwd, env, stderr: 'ignore',
  }), { timeout: 5000 });

  async function notify(args) {
    const result = await client.callTool({ name: 'notify', arguments: { message: 'Done', ...args } });
    assert.deepEqual(errors, [], 'stdout must contain only valid MCP messages');
    assert.ok(!result.isError, result.content[0].text);
    const calls = JSON.parse(result.content[0].text);
    const last = calls.at(-1);
    assert.equal(last.url, webhook.url);
    assert.equal(last.method, 'POST');
    assert.equal(last.body.text, 'Done');
    return calls;
  }
  return { notify, image, cwd };
}

test('plain text and remote images go directly to the webhook even with uploads enabled', async t => {
  const { notify } = await startServer(t, { uploads: true });
  assert.equal((await notify({})).length, 1);
  const calls = await notify({ imageUrl });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.imageUrl, imageUrl);
});

test('an allowed local image takes precedence over the remote image URL', async t => {
  const { notify, image } = await startServer(t, { uploads: true });
  const calls = await notify({ image, imageUrl });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://upload.invalid/image');
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].redirect, 'error');
  assert.equal(calls[0].body.image, png);
  assert.equal(calls[1].body.imageUrl, 'https://images.invalid/uploaded.png');
});

test('a failed upload still delivers the text notification', async t => {
  const { notify, image } = await startServer(t, { uploads: true, uploadFails: true });
  const calls = await notify({ image });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://upload.invalid/failure');
  assert.equal(calls[1].body.imageUrl, undefined);
});

test('a webhook-only JSON config sends text without uploading local files', async t => {
  const { notify, image } = await startServer(t);
  const calls = await notify({ image });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.imageUrl, undefined);
});

test('a file outside the allowed directory is skipped without losing the notification', async t => {
  const { notify, cwd } = await startServer(t, { uploads: true });
  const image = join(cwd, 'outside.png');
  writeFileSync(image, png, 'base64');
  const calls = await notify({ image });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.imageUrl, undefined);
});
