python3 - <<'P'
import re
p='src/features/today/PastDay.tsx'; s=open(p).read()
s=s.replace("  const ready = logs !== 'loading' && routine.known;","  const ready = logs !== 'loading' && routine.known;\n  { const g = globalThis as any; const now = { summary: summary.data, logs, pendingLogs, statuses, times, prayers, logging, routineDay, items: routine.items, cal: routine.calendar, lists: own.lists, plan, tasks, statusRefs, resolve, user, config: config.data }; const was = g.__was?.[day]; const diff = was ? Object.keys(now).filter((k) => (now as any)[k] !== was[k]) : ['first']; (g.__was ??= {})[day] = now; (g.__log ??= []).push(`PD ${day} ${diff.join(',')}`); }")
open(p,'w').write(s)
p='src/features/today/TodayScreen.tsx'; s=open(p).read()
s=s.replace("  const today = localDay(now);","  const today = localDay(now);\n  ((globalThis as any).__log ??= []).push('T');",1)
open(p,'w').write(s)
p='src/smoke/__tests__/slide-days.test.tsx'; s=open(p).read()
i=s.index("it('the page follows the bar"); h,t=s[:i],s[i:]
t=re.sub(r"\n  (await |expect\()", lambda m,c=[0]: (c.__setitem__(0,c[0]+1), f"\n  dump({c[0]});\n  {m.group(1)}")[1], t.split("\nit('opened again")[0])
s=h+"const dump = (n: number) => { const g = globalThis as any; const l = g.__log ?? []; g.__log = []; require('fs').appendFileSync('/tmp/dump.txt', `step ${n}: ${l.length} ${l.slice(0, 40).join(' | ')}\\n`); };\nafterEach(() => dump(-1));\n"+t+"\n"
open(p,'w').write(s)
P
npx jest --ci --forceExit --testTimeout=20000 src/smoke/__tests__/slide-days.test.tsx > /tmp/out.txt 2>&1 || true
cut -c1-900 /tmp/dump.txt
grep -vE '^\s*<|^\s*$|^\s+[a-zA-Z-]+=' /tmp/out.txt | head -5
