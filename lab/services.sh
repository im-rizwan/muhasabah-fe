#!/bin/bash
# The real server's programs with a database of their own, and the pages' day set. services.sh <programs>
set -e
mkdir -p /tmp/lab shots dist; rm -f /tmp/lab/*.txt; echo none > dist/index.html
export LAB_DB=${LAB_PG}/lab_test
psql -q "$LAB_PG/postgres" -c 'DROP DATABASE IF EXISTS lab_test WITH (FORCE)' -c 'CREATE DATABASE lab_test'
export MODE=test STRICT_LIMITS=false DISABLE_EMAIL=true EMAILS_PER_MONTH=0 EMAIL_EVERY_MS=10 JWT_SECRET=$(printf 'lab-%.0s' {1..10}) JWT_REFRESH_SECRET=$(printf 'laf-%.0s' {1..10}) DATABASE_URL=$LAB_DB PORT=3611 WEB_SIGN_UP=off TERMS_VERSIONS=2027-01-15
$1/migrate > shots/server.txt 2>&1
nohup $1/server >> shots/server.txt 2>&1 &
nohup python3 lab/serve.py > /tmp/lab/serve.log 2>&1 &
sleep 3; curl -s --noproxy localhost localhost:3611/health
