"""Starts the self-test in a preview build, beside the app."""
from pathlib import Path
def sub(p, a, b):
    s = Path(p).read_text(); assert a in s, (p, a); Path(p).write_text(s.replace(a, b, 1))
sub('index.ts', "  require('expo-router/entry');", "  require('expo-router/entry');\n  setTimeout(() => void require('@/lab/selftest').selftest(), 4000);")
