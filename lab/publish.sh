#!/bin/bash
# Puts the pictures on a branch of their own. Nothing is installed for it: they are laid out on sheets elsewhere.
set -e
[ -d shots ] || { echo "no pictures"; exit 0; }
branch="shots/$1-$GITHUB_RUN_NUMBER"
cd shots && git init -q -b "$branch" && git add .
git -c user.name=screens -c user.email=screens@users.noreply.github.com commit -qm "Pictures of $1 from $GITHUB_SHA"
git push -q "https://x-access-token:$GH_TOKEN@github.com/$GITHUB_REPOSITORY" "$branch"
echo "$branch"
