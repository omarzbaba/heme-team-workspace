#!/bin/sh
# Builds the emulator version of the app and runs the browser tests against the local Firebase emulators.
set -e
cd "$(dirname "$0")/.."
node scripts/build.mjs --emulator
exec firebase emulators:exec --only auth,firestore --project demo-heme "node --test --test-concurrency=1 ${*:-tests/e2e/*.test.mjs}"
