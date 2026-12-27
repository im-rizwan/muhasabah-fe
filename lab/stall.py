"""The app is busy for a while just after it opened, as a slow phone is. Only in this lab's build."""
from pathlib import Path
p = Path('src/web-demo/demo-native.ts'); s = p.read_text()
a = "  const go = query.go;\n"; assert a in s
p.write_text(s.replace(a, """  for (const at of (query.busy ?? '').split('.').filter(Boolean).map(Number)) setTimeout(() => {
    const until = Date.now() + 2600;
    while (Date.now() < until);
    void queryClient.invalidateQueries();
  }, at);
""" + a, 1).replace("import { applyDemo", "import { queryClient } from '@/api/query-client';\nimport { applyDemo", 1))
