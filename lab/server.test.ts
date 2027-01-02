/** The new server as the tests know it, for the app on an emulator: http://localhost:3611, for as long as the round takes. */
import http from 'node:http';
import { FakeBackend } from '../src/vault/__testutils__/backend';
/** As the live server is: it knows of no vault beside another. `/newer` makes it the one that comes. */
const make = () => {
  const b = new FakeBackend('lab@example.org', 'Correct-horse-9');
  b.account.mostBeside = null;
  return b;
};
let backend = make();
it('serves', async () => {
  const server = http.createServer((req, res) => {
    const parts: Buffer[] = [];
    req.on('data', (p: Buffer) => parts.push(p));
    req.on('end', async () => {
      const say = (status: number, body: unknown) => (res.writeHead(status, { 'content-type': 'application/json' }), res.end(JSON.stringify(body)));
      const path = req.url!.split('?')[0]!;
      if (path === '/reset') return (backend = make()), say(200, {});
      if (path === '/newer') return (backend.account.mostBeside = 2), say(200, {});
      if (path === '/beside') return say(200, { beside: backend.account.beside.length, records: backend.account.beside.map((one) => one.records.rows.size) });
      if (path === '/about') return say(200, { vault: !!backend.account.vault, deleted: backend.deleted, records: backend.account.records.rows.size, asked: backend.sent.length });
      if (/health/.test(path)) return say(200, { status: 'ok', database: 'connected' });
      if (/sign-in|email-status/.test(path)) return say(404, {});
      try {
        const answer = await backend.adapter({ url: `http://localhost:3611${req.url}`, method: req.method!, headers: req.headers as never, data: Buffer.concat(parts).toString() } as never);
        say(answer.status, answer.data);
      } catch (e) {
        const { response, message } = e as { response?: { status: number; data: unknown }; message: string };
        process.stderr.write(`${req.method} ${path}: ${message}\n`);
        say(response?.status ?? 500, response?.data ?? { success: false, error: { code: 'LAB', message } });
      }
    });
  });
  await new Promise<void>((r) => server.listen(3611, r));
  await new Promise((r) => setTimeout(r, Number(process.env.LAB_MS ?? 25 * 60_000)));
  server.close();
}, 40 * 60_000);
