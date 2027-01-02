"""The preview build only: a verse stands after the #, so the preview's own way in has to look at the path alone."""
from pathlib import Path
p = Path('src/web-demo/demo-native.ts'); s = p.read_text(); a = "go.split('?')[0]"
assert a in s; p.write_text(s.replace(a, 'go.split(/[?#]/)[0]'))
# No live address anywhere in what is built
p = Path('src/constants/config.ts'); s = p.read_text(); a = 'https://muhasabah-api.onrender.com/api/v1'; assert a in s; p.write_text(s.replace(a, 'http://localhost:3611/api/v1'))
