#!/bin/sh
# Runs a check in Safari's engine, inside Playwright's container on the VPS host. Usage: test/wk.sh webkit.mjs
ssh vps "cd ~/dev/projects/gloss; T=/var/lib/docker/volumes/openbot_openbot-data/_data/OpenBot/Agents/agent-ff296961-5d98-4b25-9c62-33411bad8457/gloss-reader-mockup/tools/node_modules; export AI_KEY=\$(doppler secrets get AI_KEY -p gloss -c prd --plain)
timeout 75 docker run --rm --init --ipc=host -m 3g --cpus 2 --user 1000 -e HOME=/tmp -e AI_KEY -e PASSWORD='correct horse battery' -e DATA=/tmp/d -e PW=/pw/playwright-core/index.mjs -v \$PWD:/g -v \$T:/pw:ro -w /g mcr.microsoft.com/playwright:v1.66.1-noble bash -c 'node server.mjs > /tmp/s.log 2>&1 & sleep 2; node test/$1; tail -4 /tmp/s.log' 2>&1 | head -40"
