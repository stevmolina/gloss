#!/bin/bash
# One-time setup, already run on 2026-12-28: repo, secrets, DNS, Dokploy app. Safe to read, not meant to be run twice.
# Set GLOSS_SERVER_IPV4 to the server's public IPv4 address before initial setup.
: "${GLOSS_SERVER_IPV4:?Set GLOSS_SERVER_IPV4 before setup}"
if ! [[ $GLOSS_SERVER_IPV4 =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then exit 1; fi
for octet in ${GLOSS_SERVER_IPV4//./ }; do
  (( 10#$octet <= 255 )) || exit 1
done
set -euo pipefail; export PATH=$HOME/.local/bin:$PATH; cd ~/dev/projects/gloss; HOST=gloss.stevmolina.com; D=https://dokploy-eu.stevmolina.com/api
gh repo view stevmolina/gloss >/dev/null 2>&1 || gh repo create stevmolina/gloss --private --description "An ebook reader that helps you understand any book" >/dev/null
[ -d .git ] || git init -q -b main; git add -A; git commit -qm "Gloss: installable reader with real books and answers" || true; git remote get-url origin >/dev/null 2>&1 || git remote add origin https://github.com/stevmolina/gloss.git; git push -qu origin main; echo pushed
doppler projects get gloss >/dev/null 2>&1 || doppler projects create gloss >/dev/null
doppler secrets get ACCESS -p gloss -c prd --plain >/dev/null 2>&1 || printf 'ACCESS="%s"\nAI_KEY="%s"\n' "$(openssl rand -hex 12)" "$(doppler secrets get GEMINI_API_KEY -p dev-cli -c dev_personal --plain)" | doppler secrets upload -p gloss -c prd --silent /dev/stdin >/dev/null; echo secrets
T=$(doppler secrets get CLOUDFLARE_DNS_TOKEN -p dev-cli -c dev --plain); Z=$(curl -s "https://api.cloudflare.com/client/v4/zones?name=stevmolina.com" -H "Authorization: Bearer $T" | jq -r '.result[0].id')
[ "$(curl -s "https://api.cloudflare.com/client/v4/zones/$Z/dns_records?name=$HOST" -H "Authorization: Bearer $T" | jq '.result|length')" = 0 ] && curl -s -X POST "https://api.cloudflare.com/client/v4/zones/$Z/dns_records" -H "Authorization: Bearer $T" -H 'content-type: application/json' -d "{\"type\":\"A\",\"name\":\"$HOST\",\"content\":\"$GLOSS_SERVER_IPV4\",\"proxied\":false}" | jq -c '{success,errors}'
K=$(doppler secrets get DOKPLOY_API_KEY -p contabo-vps -c prd --plain); api(){ curl -s -m 40 -X "$1" "$D/$2" -H "x-api-key: $K" -H 'content-type: application/json' ${3:+-d "$3"}; }
P=$(api GET project.all | jq -r '.[]|select(.name=="Gloss").projectId'); [ -n "$P" ] || api POST project.create '{"name":"Gloss","description":"Ebook reader"}' >/dev/null
E=$(api GET project.all | jq -r '.[]|select(.name=="Gloss").environments[0].environmentId'); A=$(api GET project.all | jq -r '.[]|select(.name=="Gloss").environments[0].applications[0].applicationId // empty')
[ -n "$A" ] || A=$(api POST application.create "{\"name\":\"gloss\",\"environmentId\":\"$E\"}" | jq -r .applicationId); echo "app $A"
S=$(api GET sshKey.all | jq -r '.[]|select(.name=="gloss-deploy").sshKeyId'); if [ -z "$S" ]; then t=$(mktemp -d); ssh-keygen -q -t ed25519 -N '' -C gloss-deploy -f $t/k; O=$(api GET organization.all | jq -r '.[0].id'); api POST sshKey.create "$(jq -n --rawfile a $t/k --rawfile b $t/k.pub --arg o "$O" '{name:"gloss-deploy",description:"read-only deploy key",privateKey:$a,publicKey:$b,organizationId:$o}')" | jq -c '.message? // "key saved"'; gh repo deploy-key add $t/k.pub -R stevmolina/gloss -t dokploy-contabo; rm -rf $t; S=$(api GET sshKey.all | jq -r '.[]|select(.name=="gloss-deploy").sshKeyId'); fi
api POST application.saveGitProvider "{\"applicationId\":\"$A\",\"customGitUrl\":\"git@github.com:stevmolina/gloss.git\",\"customGitBranch\":\"main\",\"customGitBuildPath\":\"/\",\"customGitSSHKeyId\":\"$S\",\"watchPaths\":[],\"enableSubmodules\":false}" | jq -c '.message? // "git ok"'
api POST application.saveBuildType "{\"applicationId\":\"$A\",\"buildType\":\"dockerfile\",\"dockerfile\":\"Dockerfile\",\"dockerContextPath\":\".\",\"dockerBuildStage\":\"\",\"herokuVersion\":\"24\",\"railpackVersion\":\"0.2.2\"}" | jq -c '.message? // "build ok"'
api POST application.saveEnvironment "$(jq -n --arg a "$A" --arg e "ACCESS=$(doppler secrets get ACCESS -p gloss -c prd --plain)
AI_KEY=$(doppler secrets get AI_KEY -p gloss -c prd --plain)" '{applicationId:$a,env:$e,buildArgs:"",buildSecrets:"",createEnvFile:false}')" | jq -c '.message? // "env ok"'
api POST application.update "{\"applicationId\":\"$A\",\"memoryLimit\":\"268435456\",\"autoDeploy\":true}" | jq -c '.message? // "limits ok"'
[ "$(api GET "application.one?applicationId=$A" | jq '.mounts|length')" != 0 ] || api POST mounts.create "{\"type\":\"volume\",\"volumeName\":\"gloss-data\",\"mountPath\":\"/data\",\"serviceId\":\"$A\",\"serviceType\":\"application\"}" | jq -c '.message? // "volume ok"'
[ "$(api GET "application.one?applicationId=$A" | jq '.domains|length')" != 0 ] || api POST domain.create "{\"applicationId\":\"$A\",\"host\":\"$HOST\",\"port\":8080,\"https\":true,\"certificateType\":\"letsencrypt\",\"path\":\"/\",\"domainType\":\"application\"}" | jq -c '.message? // "domain ok"'
R=$(api GET "application.one?applicationId=$A" | jq -r .refreshToken); gh api repos/stevmolina/gloss/hooks --jq '.[].config.url' | grep -q dokploy-eu || gh api repos/stevmolina/gloss/hooks -f name=web -F active=true -f 'events[]=push' -f "config[url]=$D/deploy/$R" -f config[content_type]=json --jq '.active'
api POST application.deploy "{\"applicationId\":\"$A\"}" | jq -c '.message? // "deploying"'
