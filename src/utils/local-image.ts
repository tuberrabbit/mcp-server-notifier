import { constants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import path from 'node:path';

const MAX_BYTES = 10 * 1024 * 1024;

// Require matching file extensions and binary signatures. Do not accept SVG
// or other text formats as images.
function matchesFormat(ext: string, data: Buffer): boolean {
  if (data.length < 24) return false;
  switch (ext) {
    case '.png':
      return data.subarray(0, 16).equals(Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')) &&
        data.includes('IDAT') && data.subarray(-12).equals(Buffer.from('0000000049454e44ae426082', 'hex'));
    case '.jpg':
    case '.jpeg':
      return data.readUInt16BE(0) === 0xffd8 && data[2] === 0xff &&
        data.readUInt16BE(data.length - 2) === 0xffd9;
    case '.gif':
      return /^GIF8[79]a$/.test(data.toString('latin1', 0, 6)) && data.at(-1) === 0x3b;
    case '.webp':
      return data.toString('latin1', 0, 4) === 'RIFF' && data.readUInt32LE(4) === data.length - 8 &&
        /^WEBPVP8[ LX]$/.test(data.toString('latin1', 8, 16));
    default:
      return false;
  }
}

export async function readLocalImage(imageDir: string, input: string): Promise<Buffer> {
  if (!path.isAbsolute(imageDir) || !input || input.includes('\0')) {
    throw new Error('Invalid image path');
  }

  const relative = path.relative(imageDir, path.resolve(imageDir, input));
  if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    throw new Error('Image outside upload directory');
  }

  const ext = path.extname(relative).toLowerCase();
  if (!['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext)) {
    throw new Error('Unsupported image extension');
  }

  const directory = path.resolve(imageDir);
  const granted = await lstat(directory, { bigint: true });
  if (!granted.isDirectory()) {
    throw new Error('Upload directory must not be a symbolic link');
  }
  const root = await realpath(directory);
  const resolved = await lstat(root, { bigint: true });
  if (root === path.parse(root).root || granted.dev !== resolved.dev || granted.ino !== resolved.ino) {
    throw new Error('Invalid upload directory');
  }
  const file = path.join(root, relative);
  if (await realpath(file) !== file) {
    throw new Error('Symbolic links are not allowed');
  }

  // Check the opened handle against the approved regular file before reading.
  // O_NONBLOCK avoids waiting on a FIFO if the file changes between checks.
  const before = await lstat(file, { bigint: true });
  if (!before.isFile() || before.nlink !== 1n || before.size <= 0n || before.size > MAX_BYTES) {
    throw new Error('Invalid image file or size');
  }
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const current = await handle.stat({ bigint: true });
    if (before.dev !== current.dev || before.ino !== current.ino ||
        before.size !== current.size || current.nlink !== 1n || await realpath(file) !== file) {
      throw new Error('Image file changed');
    }

    // Bound the read even if the file grows after stat.
    const data = Buffer.alloc(Number(current.size));
    let offset = 0;
    while (offset < data.length) {
      const { bytesRead } = await handle.read(data, offset, data.length - offset, offset);
      if (!bytesRead) throw new Error('Incomplete image');
      offset += bytesRead;
    }
    if (!matchesFormat(ext, data)) {
      throw new Error('Unsupported or mismatched image format');
    }
    return data;
  } finally {
    await handle.close();
  }
}
