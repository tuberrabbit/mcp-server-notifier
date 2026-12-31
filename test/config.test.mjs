import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { loadConfig } from '../build/config/index.js';

const webhook = { type: 'generic', url: 'https://webhook.invalid/' };
const defaultApi = 'https://api.imgur.com/3/image';
const customApi = 'https://upload.invalid/image';

// Keep discovery of both config files and all environment overrides isolated.
function setup(t) {
  const saved = { cwd: process.cwd(), env: process.env };
  const home = mkdtempSync(join(tmpdir(), 'notifier-config-'));
  t.after(() => {
    process.chdir(saved.cwd);
    process.env = saved.env;
    rmSync(home, { recursive: true, force: true });
  });
  const project = join(home, 'project');
  const user = join(home, '.config', 'mcp-notifier');
  const imageDir = join(home, 'images');
  mkdirSync(project);
  mkdirSync(user, { recursive: true });
  mkdirSync(imageDir);
  process.chdir(project);
  process.env = { HOME: home };
  const write = (dir, imgur) => writeFileSync(
    join(dir, 'webhook-config.json'), JSON.stringify({ webhook, imgur })
  );
  return { project, user, imageDir, write };
}

test('empty configurations and incomplete environment settings leave uploads disabled', t => {
  const { project, imageDir, write } = setup(t);
  process.env.WEBHOOK_URL = webhook.url;
  assert.equal(loadConfig().imgur, undefined);
  process.env.IMGUR_CLIENT_ID = 'client';
  assert.equal(loadConfig().imgur, undefined);
  process.env.IMGUR_IMAGE_DIR = 'relative';
  assert.equal(loadConfig().imgur, undefined);
  process.env.IMGUR_IMAGE_DIR = imageDir;
  assert.deepEqual(loadConfig().imgur, { clientId: 'client', imageDir, apiUrl: defaultApi });
  delete process.env.IMGUR_CLIENT_ID;
  for (const imgur of [undefined, {}, { clientId: '   ' }, { apiUrl: customApi }]) {
    write(project, imgur);
    assert.equal(loadConfig().imgur, undefined);
  }
});

test('home settings enable uploads and environment overrides win', t => {
  const { user, imageDir, write } = setup(t);
  const imgur = { clientId: 'client', imageDir, apiUrl: customApi };
  write(user, imgur);
  assert.deepEqual(loadConfig().imgur, imgur);
  process.env.IMGUR_CLIENT_ID = 'override';
  process.env.IMGUR_API_URL = defaultApi;
  process.env.IMGUR_IMAGE_DIR = join(imageDir, 'another');
  assert.deepEqual(loadConfig().imgur, {
    clientId: 'override', imageDir: process.env.IMGUR_IMAGE_DIR, apiUrl: defaultApi,
  });
});

test('project settings cannot grant filesystem access or redirect uploads', t => {
  const { project, user, imageDir, write } = setup(t);
  write(user, { clientId: 'home', imageDir });
  write(project, { clientId: 'client', imageDir });
  assert.equal(loadConfig().imgur, undefined);
  process.env.IMGUR_IMAGE_DIR = imageDir;
  assert.deepEqual(loadConfig().imgur, { clientId: 'client', imageDir, apiUrl: defaultApi });
  write(project, { clientId: 'client', apiUrl: customApi });
  assert.equal(loadConfig().imgur, undefined);
  process.env.IMGUR_API_URL = defaultApi;
  assert.equal(loadConfig().imgur.apiUrl, defaultApi);
});
