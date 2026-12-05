import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import { connect } from 'node:net';
import type { Duplex } from 'node:stream';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
const proxyModule = '../deployment/self-host/docker-proxy.mjs';
const { upgradeBody } = (await import(proxyModule)) as {
  upgradeBody(request: http.IncomingMessage, socket: Duplex): Promise<Buffer[]>;
};

async function collectUpgradeBody({
  body,
  contentLength = Buffer.byteLength(body),
  end = false,
  separate = true,
  omitContentLength = false,
}: {
  body: string;
  contentLength?: number;
  end?: boolean;
  separate?: boolean;
  omitContentLength?: boolean;
}) {
  const server = http.createServer();
  let capture!: (value: { result: Promise<Buffer>; socket: Duplex }) => void;
  const upgraded = new Promise<{ result: Promise<Buffer>; socket: Duplex }>((resolve) => {
    capture = resolve;
  });
  server.on('upgrade', (request, socket, head) => {
    if (head.length) socket.unshift(head);
    const result = upgradeBody(request, socket).then((chunks: Buffer[]) => Buffer.concat(chunks));
    result.catch(() => {});
    capture({ result, socket });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('The test server did not listen.');
  const client = connect(address.port, '127.0.0.1');
  await once(client, 'connect');
  const lengthHeader = omitContentLength ? '' : `Content-Length: ${contentLength}\r\n`;
  const headers = `POST /exec/${'a'.repeat(64)}/start HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: Upgrade\r\nUpgrade: tcp\r\nContent-Type: application/json\r\n${lengthHeader}\r\n`;
  if (separate) {
    client.write(headers);
    await delay(200);
    client.write(body);
  } else client.write(headers + body);
  if (end) client.end();
  const { result, socket } = await upgraded;
  try {
    return await result;
  } finally {
    client.destroy();
    socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('upgradeBody collects a delayed upgrade request body', async () => {
  const body = JSON.stringify({ Detach: false, Tty: false });
  const received = await collectUpgradeBody({ body });
  assert.equal(received.toString(), body);
  assert.ok([27, 28].includes(received.length));
});

test('upgradeBody treats a missing Content-Length as zero bytes', async () => {
  const received = await collectUpgradeBody({ body: '', omitContentLength: true });
  assert.equal(received.length, 0);
});

test('upgradeBody rejects when the connection ends before Content-Length bytes arrive', async () => {
  const body = JSON.stringify({ Detach: false, Tty: false });
  await assert.rejects(
    collectUpgradeBody({ body, contentLength: Buffer.byteLength(body) + 1, end: true }),
    /The request body ended early\./,
  );
});

test('upgradeBody rejects a Content-Length over 65536', async () => {
  await assert.rejects(
    collectUpgradeBody({ body: '{}', contentLength: 65_537, end: true }),
    /Invalid body length\./,
  );
});

test('upgradeBody rejects bytes beyond Content-Length', async () => {
  const body = JSON.stringify({ Detach: false, Tty: false });
  await assert.rejects(
    collectUpgradeBody({ body, contentLength: Buffer.byteLength(body) - 1 }),
    /Request too large\./,
  );
});

test('upgradeBody collects a body already buffered in the upgrade head', async () => {
  const body = JSON.stringify({ Detach: false, Tty: false });
  const received = await collectUpgradeBody({ body, separate: false });
  assert.equal(received.toString(), body);
});
