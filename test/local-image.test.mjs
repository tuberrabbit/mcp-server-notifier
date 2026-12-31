import assert from 'node:assert/strict';
import {
  linkSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, truncateSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, parse } from 'node:path';
import test from 'node:test';
import { readLocalImage } from '../build/utils/local-image.js';

// One-pixel images, with no image tools needed at test time.
const jpeg = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
const gif = 'R0lGODlhAQABAPAAAAAAAAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';
const webp = 'UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAgA0JaQAA3AA/vv9UAA=';

function setup(t) {
  const tmp = mkdtempSync(join(tmpdir(), 'notifier-images-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const dir = join(tmp, 'images');
  const other = join(tmp, 'images-other');
  mkdirSync(dir);
  mkdirSync(other);
  const outside = join(other, 'outside.gif');
  writeFileSync(outside, gif, 'base64');
  return { tmp, dir, other, outside };
}

test('relative and absolute image paths resolve inside the upload directory', async t => {
  const { dir } = setup(t);
  mkdirSync(join(dir, 'charts'));
  for (const [name, image] of Object.entries({ 'photo.JPG': jpeg, 'photo.jpeg': jpeg, 'tiny.gif': gif, 'preview.webp': webp })) {
    const relative = join('charts', name);
    const absolute = join(dir, relative);
    writeFileSync(absolute, image, 'base64');
    for (const input of [relative, absolute]) {
      assert.equal((await readLocalImage(dir, input)).toString('base64'), image);
    }
  }
});

test('rejects paths outside the directory and filesystem root grants', async t => {
  const { dir, outside } = setup(t);
  await assert.rejects(readLocalImage(dir, outside));
  await assert.rejects(readLocalImage(dir, '../images-other/outside.gif'));
  await assert.rejects(readLocalImage(parse(dir).root, outside));
  await assert.rejects(readLocalImage('.', outside));
});

test('rejects symbolic links at the root, inside the directory and at the file', async t => {
  const { tmp, dir, other, outside } = setup(t);
  const alias = join(tmp, 'alias');
  symlinkSync(other, alias, 'dir');
  symlinkSync(other, join(dir, 'subdir'), 'dir');
  symlinkSync(outside, join(dir, 'alias.gif'));
  await assert.rejects(readLocalImage(alias, 'outside.gif'));
  await assert.rejects(readLocalImage(dir, 'subdir/outside.gif'));
  await assert.rejects(readLocalImage(dir, 'alias.gif'));
});

test('rejects hard links, directories and empty files', async t => {
  const { dir, outside } = setup(t);
  linkSync(outside, join(dir, 'linked.gif'));
  mkdirSync(join(dir, 'folder.gif'));
  writeFileSync(join(dir, 'empty.png'), '');
  for (const name of ['linked.gif', 'folder.gif', 'empty.png']) {
    await assert.rejects(readLocalImage(dir, name), /file or size/);
  }
});

test('accepts 10 MiB and rejects one byte more before reading the file', async t => {
  const { dir } = setup(t);
  const large = join(dir, 'large.webp');
  // Pad the WebP container with an ignorable RIFF chunk.
  const bytes = Buffer.alloc(10 * 1024 * 1024);
  const end = Buffer.from(webp, 'base64').copy(bytes);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('JUNK', end);
  bytes.writeUInt32LE(bytes.length - end - 8, end + 4);
  writeFileSync(large, bytes);
  assert.equal((await readLocalImage(dir, large)).length, bytes.length);
  truncateSync(large, bytes.length + 1);
  await assert.rejects(readLocalImage(dir, large), /file or size/);
});

test('rejects mislabeled files, unsupported extensions and incomplete signatures', async t => {
  const { dir } = setup(t);
  for (const [name, content] of [
    ['plain.png', Buffer.alloc(64, 'a')],
    ['wrong.jpg', Buffer.from(gif, 'base64')],
    ['image.txt', Buffer.from(webp, 'base64')],
    ['truncated.gif', Buffer.from(gif, 'base64').subarray(0, -1)],
  ]) {
    writeFileSync(join(dir, name), content);
    await assert.rejects(readLocalImage(dir, name));
  }
});
