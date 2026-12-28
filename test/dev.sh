#!/bin/sh
# Local server with the real key from Doppler. Usage: test/dev.sh
cd "$(dirname "$0")/.." && pkill -f "node server.mjs" 2>/dev/null; AI_KEY=$(ssh vps 'doppler secrets get GEMINI_API_KEY -p dev-cli -c dev_personal --plain') PASSWORD='correct horse battery' PORT=8080 DATA=/tmp/gloss-data nohup node server.mjs > /tmp/gloss.log 2>&1 &
sleep 4; curl -s localhost:8080/health
