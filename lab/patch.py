"""The preview build: the app as it really keeps things, with marks of where the time goes. Never in the app itself."""
from pathlib import Path
def sub(p, a, b):
    s = Path(p).read_text(); assert a in s, (p, a); Path(p).write_text(s.replace(a, b, 1))
L = "(globalThis as any).lab?."
sub('src/web-demo/demo-native.ts', "  applyDemo(stateFrom(", "  // eslint-disable-next-line @typescript-eslint/no-require-imports\n  if (!(require('@/lab/kept') as typeof import('@/lab/kept')).installKept()) applyDemo(stateFrom(")
sub('src/ledger/here.ts', "setKeeper((asked) => keep.ask(asked));", "setKeeper(async (asked) => {\n  const t = Date.now();\n  const answer = await keep.ask(asked);\n  " + L + "(`answered in ${Date.now() - t} ms: ${asked.method} ${asked.path}`);\n  return answer;\n});")
sub('src/features/today/PrayerSheets.tsx', "  const onMark = (index: number) => {\n", "  const onMark = (index: number) => {\n    " + L + "(`PRESS prayer ${index}`);\n")
R = 'src/features/rhythm/ui/RhythmScreen.tsx'
sub(R, "  const styles = useStyles();\n  const today = useRhythmToday();", "  const labT = Date.now();\n  const styles = useStyles();\n  const today = useRhythmToday();")
sub(R, "  return (\n    <>\n      <TabScreen webWidth=\"content\" title=\"Rhythm\"", "  useLayoutEffect(() => {\n    const last = days.get(today);\n    " + L + "(`rhythm drawn in ${Date.now() - labT} ms: today ${last?.prayers ?? 0} prayers on the calendar, ${data?.days.find((d) => d.date === today)?.prayers ?? 0} counted, ${view ? view.headline : 'no numbers'}`);\n  });\n  return (\n    <>\n      <TabScreen webWidth=\"content\" title=\"Rhythm\"")
sub(R, "import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';", "import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';")
T = 'src/components/layout/FloatingTabBar.tsx'
sub(T, "          const event = navigation.emit", "          " + L + "(`PRESS tab ${id}`);\n          const event = navigation.emit")
sub('src/features/rhythm/ahead.ts', "  await queryClient.fetchQuery(", "  const labT = Date.now();\n  await queryClient.fetchQuery(")
sub('src/features/rhythm/ahead.ts', ".catch(() => undefined);\n}", ".catch(() => undefined);\n  " + L + "(`counted ahead in ${Date.now() - labT} ms`);\n}")
