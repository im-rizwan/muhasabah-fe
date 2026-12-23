import fs from 'fs';
import { replay, type Recorded } from '../__testutils__/replay';

const file = process.env.REPLAY ?? '/tmp/rec.jsonl';
it('replays', async () => {
  const rows = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((r): Recorded => ({ ...r, user: r.auth?.split('.')[1] ? (() => { try { const p = JSON.parse(Buffer.from(r.auth.split('.')[1], 'base64url').toString()); return p.sub ?? p.userId ?? p.id ?? null; } catch { return null; } })() : null }));
  const now = jest.spyOn(Date, 'now');
  const { asked, differences, people } = await replay(rows.filter((r: any) => !r.raw), (ms) => now.mockReturnValue(ms));
  now.mockRestore();
  const by: Record<string, number> = {};
  for (const d of differences) by[d.test] = (by[d.test] ?? 0) + 1;
  fs.writeFileSync('/tmp/replay.txt', [`asked ${asked}, people ${people}, differences ${differences.length} in ${Object.keys(by).length} tests`, ...differences.map((d) => `${d.test}\n   ${d.ask}\n   ${d.what}`)].join('\n'));
}, 600000);
