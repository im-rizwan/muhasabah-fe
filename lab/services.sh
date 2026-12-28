#!/bin/bash
# The real server's programs with a database of their own, the website, and the other phone. services.sh <programs>
set -e
mkdir -p /tmp/lab shots; rm -f /tmp/lab/*.txt /tmp/lab/stop
export LAB_DB=${LAB_PG}/lab_test
psql -q "$LAB_PG/postgres" -c 'DROP DATABASE IF EXISTS lab_test WITH (FORCE)' -c 'CREATE DATABASE lab_test'
export MODE=test STRICT_LIMITS=false DISABLE_EMAIL=true EMAILS_PER_MONTH=0 EMAIL_EVERY_MS=10 JWT_SECRET=$(printf 'lab-%.0s' {1..10}) JWT_REFRESH_SECRET=$(printf 'laf-%.0s' {1..10}) DATABASE_URL=$LAB_DB PORT=3611 WEB_SIGN_UP=off
$1/migrate > shots/server.txt 2>&1
nohup $1/server >> shots/server.txt 2>&1 &
nohup python3 lab/serve.py > /tmp/lab/serve.log 2>&1 &
sleep 2
nohup npx jest -c lab/jest.partner.js --rootDir . --forceExit > shots/partner.txt 2>&1 &
for i in $(seq 120); do [ -f /tmp/lab/partner.txt ] && break; sleep 1; done
cat /tmp/lab/partner.txt; echo; curl -s --noproxy localhost localhost:3611/health; curl -s -o /dev/null -w ' site %{http_code}\n' --noproxy localhost localhost:8082/with-your-phone
