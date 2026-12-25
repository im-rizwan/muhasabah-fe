"""The lab's builds only: ?born=1996-03-14 gives the made-up person a date of birth, with the time ahead on."""
from pathlib import Path
p = Path('src/web-demo/demo-core.ts'); s = p.read_text()
def put(a, b):
    global s
    assert a in s, a; s = s.replace(a, b)
put("const isWorld =", "let born: string | null = null;\nconst withBorn = <T extends object>(u: T): T => (born ? { ...u, birthDate: `${born}T00:00:00.000Z`, timeAhead: true } : u);\nconst isWorld =")
put("  const data = params.get('data')", "  born = params.get('born') ?? born;\n  const data = params.get('data')")
put("state.account === 'new' ? SMOKE_NEW_USER : SMOKE_USER) : null", "withBorn(state.account === 'new' ? SMOKE_NEW_USER : SMOKE_USER)) : null")
put("sessionUserStore.set(state.account === 'new' ? SMOKE_NEW_USER : SMOKE_USER)", "sessionUserStore.set(withBorn(state.account === 'new' ? SMOKE_NEW_USER : SMOKE_USER))")
p.write_text(s)
