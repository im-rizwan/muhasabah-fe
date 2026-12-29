/** The server's answers for signing up, as ANSWERS.md has them, chosen by the start of the address. */
import fs from 'node:fs'; import http from 'node:http'; import path_ from 'node:path';
const DIST = path_.resolve('dist'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.svg': 'image/svg+xml' };
const tries = {}; const asked = [];
http.createServer((q, r) => {
  if (q.url.startsWith('/saw')) { asked.push(`${new Date().toISOString().slice(14, 22)} ${decodeURIComponent(q.url.slice(5))}`); return void r.end('ok'); }
  let t = ''; q.on('data', (d) => (t += d)).on('end', () => {
    if (q.method === 'GET' && !q.url.startsWith('/api') && q.url !== '/asked' && fs.existsSync(DIST)) {
      let f = path_.join(DIST, decodeURIComponent(new URL(q.url, 'http://x').pathname));
      if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path_.join(DIST, 'index.html');
      r.writeHead(200, { 'content-type': T[path_.extname(f)] ?? 'application/octet-stream' }); return void fs.createReadStream(f).pipe(r);
    }
    const path = q.url.split('?')[0], b = t ? JSON.parse(t) : {};
    const say = (s, o) => { asked.push(`${q.method} ${path} ${JSON.stringify({ ...b, password: b.password && 'set' })} -> ${s}`); r.writeHead(s, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
    const ok = (data) => say(200, { success: true, data }), no = (s, code) => say(s, { success: false, error: { code, message: code } });
    if (path === '/asked') { r.end(asked.join('\n')); return; }
    if (/health/.test(path)) return ok({ status: 'ok', database: 'connected' });
    const who = String(b.email ?? '').split('@')[0], n = (tries[path + who] = (tries[path + who] ?? 0) + 1);
    if (path.endsWith('/auth/register')) return who === 'has' && b.sayIfTaken ? no(409, 'EMAIL_TAKEN') : ok({ email: b.email, message: '', signUp: `N-${who}` });
    if (path.endsWith('/auth/verify-email')) {
      if (b.signUp !== `N-${who}`) return no(422, 'OPERATIONAL_ERROR');
      if (who === 'lost' && Date.now() - (tries.lostAt ??= Date.now()) < 6000) /* the phone tries again by itself at once */ return void (asked.push('verify-email: no answer'), q.socket.destroy());
      return who === 'done' ? no(409, 'EMAIL_TAKEN') : no(422, 'OPERATIONAL_ERROR');
    }
    if (path.endsWith('/auth/resend-verification')) return who === 'old' ? no(404, 'SIGN_UP_NOT_FOUND') : who === 'full' ? no(503, 'EMAIL_LIMIT') : ok({ message: '' });
    if (path.endsWith('/auth/login')) return no(401, 'INVALID_CREDENTIALS');
    if (path.endsWith('/auth/forgot-password')) return ok({ message: '' });
    return no(404, 'OPERATIONAL_ERROR');
  });
}).listen(3611);
