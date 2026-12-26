#!/bin/bash
# Lays the pictures out on sheets and puts them on a branch of their own.
set -e
[ -d shots ] || { echo "no pictures"; exit 0; }
python3 -m venv /tmp/v && /tmp/v/bin/pip -q install pillow
/tmp/v/bin/python lab/sheets.py shots /tmp/sheets
mkdir -p /tmp/sheets/whole && for f in shots/*.png; do /tmp/v/bin/python -c "import sys;from PIL import Image;Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2],quality=90)" "$f" "/tmp/sheets/whole/$(basename "$f" .png).jpg"; done
cp shots/*.txt shots/*.json /tmp/sheets/ 2>/dev/null || true
branch="shots/$1-$GITHUB_RUN_NUMBER"
cd /tmp/sheets && git init -q -b "$branch" && git add . 
git -c user.name=screens -c user.email=screens@users.noreply.github.com commit -qm "Pictures of $1 from $GITHUB_SHA"
git push -q "https://x-access-token:$GH_TOKEN@github.com/$GITHUB_REPOSITORY" "$branch"
echo "$branch"
