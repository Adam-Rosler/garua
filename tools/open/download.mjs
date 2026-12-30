import fs from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { check, MiB, openFile, stat } from './catalog.mjs';
import { inspectZip, writeAll } from './zip.mjs';

const mb = bytes => (bytes / MiB).toFixed(1) + ' MiB';

function partialSize(fd) {
  const s = fs.fstatSync(fd);
  check(s.isFile() && s.nlink === 1, 'Refusing linked download cache file');
  return s.size;
}

async function transfer(fd, pack, request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(Error('Download stalled for 90 seconds')), 90_000);
  try {
    let pos = partialSize(fd);
    const headers = { 'Accept-Encoding': 'identity' };
    if (pos) {
      headers.Range = `bytes=${pos}-`;
      console.log(`  Resuming at ${mb(pos)}`);
    }
    const res = await request(pack.url, { headers, signal: controller.signal });
    check(!res.url || res.url.startsWith('https://'), 'Insecure download redirect');
    if (res.status === 206) {
      check(res.headers.get('content-range') === `bytes ${pos}-${pack.bytes - 1}/${pack.bytes}`,
        'Server returned a different byte range');
    } else if (res.status === 200) {
      pos = 0; // Server ignored Range. Never append a full response to a prefix.
    } else {
      if (res.status === 416) fs.ftruncateSync(fd);
      const err = Error(`HTTP ${res.status}`);
      err.permanent = res.status < 500 && ![408, 416, 429].includes(res.status);
      throw err;
    }
    const length = res.headers.get('content-length');
    check(length === null || length === String(pack.bytes - pos), 'Unexpected Content-Length');
    check((res.headers.get('content-encoding') ?? 'identity') === 'identity', 'Unexpected Content-Encoding');
    check(res.body, 'Empty download');
    if (!pos) fs.ftruncateSync(fd);
    let report = pos + 64 * MiB;
    for await (const chunk of res.body) {
      timer.refresh();
      check(pos + chunk.length <= pack.bytes, 'Download exceeds locked size');
      writeAll(fd, chunk);
      pos += chunk.length;
      if (pos >= report) {
        console.log(`  ${mb(pos)} of ${mb(pack.bytes)}`);
        report = pos + 64 * MiB;
      }
    }
    check(pos === pack.bytes, `Incomplete download (${pos} of ${pack.bytes} bytes)`);
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

// Keep interrupted downloads across invocations. The complete ZIP (including
// any previously cached prefix) must match the lock before the first write.
export async function download(file, pack, request = fetch) {
  const fd = stat(file) ? openFile(file, fs.constants.O_RDWR | fs.constants.O_APPEND) :
    fs.openSync(file, 'ax+', 0o600);
  try {
    for (let attempt = 0; ; attempt++) {
      const size = partialSize(fd);
      if (size > pack.bytes) fs.ftruncateSync(fd);
      try {
        if (size !== pack.bytes) await transfer(fd, pack, request);
        try { return { fd, ...inspectZip(fd, pack) }; }
        catch (err) {
          fs.ftruncateSync(fd);
          throw err;
        }
      } catch (err) {
        if (err.code === 'ENOSPC') throw err;
        if (attempt >= 2 || err.permanent) {
          throw Error(`${err.message}. Retry npm run assets or save ${pack.url} and use --from <folder>.`);
        }
        console.warn(`  ${err.message}. Retrying…`);
        await delay(500 * (attempt + 1));
      }
    }
  } catch (err) {
    fs.closeSync(fd);
    throw err;
  }
}
