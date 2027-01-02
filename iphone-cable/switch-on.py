"""Turns a fresh checkout into the test app: its own names, and Screen time on. Run from the repository's root."""
from pathlib import Path

NAME = 'com.muhasabah.screentime'


def change(file, before, after):
    p = Path(file)
    s = p.read_text()
    assert s.count(before) == 1, f'{file}: {s.count(before)} times {before}'
    p.write_text(s.replace(before, after))


change('app.json', '"bundleIdentifier": "com.muhasabah.app"', f'"bundleIdentifier": "{NAME}"')
change('app.json', '"./plugins/with-pause-iphone", { "screenTime": false }', '"./plugins/with-pause-iphone", { "screenTime": true }')
change('src/features/pause/words.ts', 'IPHONE_HAS_IT = false', 'IPHONE_HAS_IT = true')
change('modules/pause/ios/Shared/PauseShelf.swift', '"group.com.muhasabah.app"', f'"group.{NAME}"')
