#!/bin/bash
# Lays the pictures out on sheets and puts them on a branch of their own.
set -e
[ -d shots ] || { echo "no pictures"; exit 0; }
python3 -m venv /tmp/v && /tmp/v/bin/pip -q install pillow
/tmp/v/bin/python lab/sheets.py shots /tmp/sheets
cp -r shots/film-* /tmp/sheets/ 2>/dev/null || true
cp shots/*.txt shots/*.json shots/*.mp4 shots/raw-* /tmp/sheets/ 2>/dev/null || true
branch="shots/$1-$GITHUB_RUN_NUMBER"
cd /tmp/sheets && git init -q -b "$branch" && git add . 
git -c user.name=screens -c user.email=screens@users.noreply.github.com commit -qm "Pictures of $1 from $GITHUB_SHA"
git push -q "https://x-access-token:$GH_TOKEN@github.com/$GITHUB_REPOSITORY" "$branch"
echo "$branch"
