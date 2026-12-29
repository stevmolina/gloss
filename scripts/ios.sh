#!/bin/bash
# Builds the iPhone and iPad app. GitHub runs it from .github/workflows/ios.yml on a Mac; `web` also works on Linux.
set -euo pipefail
cd "$(dirname "$0")/.."
team=XH364AH8HH id=com.stevmolina.gloss out="$PWD/build-ios" project=ios/App/App.xcodeproj
case "${1:-}" in
  web)
    npx -y pnpm@10 install --frozen-lockfile
    node build.mjs app
    npx cap sync ios
    ;;
  check)
    # The app on a simulator, talking to this repo's own server, with a stand-in for the model and one for Google.
    export GLOSS_API=http://localhost:8080/api/ai
    mkdir -p "$out/test-local"
    trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
    bash scripts/ios.sh web
    node build.mjs
    node test/fake-ai.mjs &
    node test/fake-google.mjs &
    export GOOGLE_CLIENT_ID=test-client GOOGLE_CLIENT_SECRET=test-secret TEST_GOOGLE=http://localhost:9091 PUBLIC_URL=http://localhost:8080 OWNERS=owner@example.com PASSWORD='correct horse battery'
    AI_BASE=http://localhost:9090 AI_KEY=none DATA="$out/data" node server.mjs > "$out/server.log" 2>&1 &
    # Only this throwaway build may use http, and only to this machine.
    /usr/libexec/PlistBuddy -c 'Add :NSAppTransportSecurity dict' -c 'Add :NSAppTransportSecurity:NSAllowsLocalNetworking bool true' ios/App/App/Info.plist
    device() { xcrun simctl list devices available -j | NAME="$1" node -e 'const d=Object.entries(JSON.parse(require("fs").readFileSync(0)).devices).filter(([r])=>/iOS/.test(r)).sort(([a],[b])=>b.localeCompare(a,"en",{numeric:true})).flatMap(([,l])=>l).filter(x=>new RegExp(process.env.NAME).test(x.name));if(!d[0])throw Error("no simulator like "+process.env.NAME);console.log(d[0].udid)'; }
    phone=$(device '^iPhone \d+( Pro)?$') pad=$(device '^iPad (Pro|Air) 11-inch')
    xcrun simctl boot "$phone" || true
    # One build for both, with the pictures and colours of both.
    xcodebuild build-for-testing -project "$project" -scheme App -destination "id=$phone" -derivedDataPath "$out/dd" CODE_SIGNING_ALLOWED=NO ENABLE_ONLY_ACTIVE_RESOURCES=NO -quiet
    ok=0
    # drive <simulator> <film and log name> <which tests …>  Each one after the first starts with a freshly installed app.
    drive() {
      xcrun simctl boot "$1" 2>/dev/null || true
      xcrun simctl bootstatus "$1" -b
      xcrun simctl status_bar "$1" override --time 9:41 --batteryState charged --batteryLevel 100
      xcrun simctl io "$1" recordVideo --codec h264 --force "$out/test-local/$2.mp4" &
      local film=$! sim=$1 name=$2; shift 2; : > "$out/test-local/$name.log"
      for tests in "$@"; do
      xcrun simctl uninstall "$sim" "$id" || true
      TEST_RUNNER_SHOTS="$out/test-local" TEST_RUNNER_BOOKS="$PWD/samples" xcodebuild test-without-building -project "$project" -scheme App -destination "id=$sim" -derivedDataPath "$out/dd" $tests >> "$out/test-local/$name.log" 2>&1 || ok=$?
      done
      # One more start without the test tools, so the film shows what a tap on the icon shows.
      xcrun simctl terminate "$sim" "$id" || true; sleep 1; xcrun simctl launch "$sim" "$id" || true; sleep 5
      kill -INT "$film" && wait "$film" || true
      xcrun simctl shutdown "$sim" || true
      grep -E "Test Case|error:|never saw|Executed" "$out/test-local/$name.log" || true
    }
    # Test offline with the bundled sample before the ordinary clean installs.
    public="$out/dd/Build/Products/Debug-iphonesimulator/App.app/public"
    clean_graph() {
      cp dist-app/index.html "$public/index.html"
      rm -f "$public/fixture.js"
    }
    trap 'clean_graph; kill $(jobs -p) 2>/dev/null || true' EXIT
    node test/graph-simulator.mjs "$public"
    drive "$phone" graphPhone -only-testing:GlossUITests/GlossUITests/testGraphOffline
    drive "$pad" graphPad -only-testing:GlossUITests/GlossUITests/testGraphOffline
    clean_graph
    trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
    mkdir -p "$out/shots"
    for f in "$out"/test-local/graph{Phone,Pad}*.{mp4,png}; do
      if [[ -f "$f" ]]; then cp "$f" "$out/shots/"; fi
    done
    drive "$phone" iphone "-skip-testing:GlossUITests/GlossUITests/testStudySync -skip-testing:GlossUITests/GlossUITests/testGraphOffline -skip-testing:GlossUITests/GlossUITests/testPad -skip-testing:GlossUITests/GlossUITests/testPadSignIn -skip-testing:GlossUITests/GlossUITests/testPlanAnswer -skip-testing:GlossUITests/GlossUITests/testPlanRevoked"
    drive "$pad" ipad -only-testing:GlossUITests/GlossUITests/testPad -only-testing:GlossUITests/GlossUITests/testPadSignIn
    # Only the phone receives sample notes. The tablet must obtain them through sync.
    trap 'clean_graph; kill $(jobs -p) 2>/dev/null || true' EXIT
    node test/graph-simulator.mjs "$public" study
    drive "$phone" studyPhone -only-testing:GlossUITests/GlossUITests/testStudySync
    clean_graph
    drive "$pad" studyPad -only-testing:GlossUITests/GlossUITests/testStudySync
    for f in "$out"/test-local/study*.png; do
      if [[ -f "$f" ]]; then cp "$f" "$out/shots/"; fi
    done
    # Each fresh install has its own device ID. Give it a fresh loopback provider, too.
    for scenario in Answer Revoked Pad; do
      node test/device-openai.mjs &
      provider=$!
      curl -fsS --retry 8 --retry-connrefused --retry-delay 1 http://127.0.0.1:19191/counts >/dev/null
      kill -0 "$provider"
      if [[ "$scenario" == Pad ]]; then
        drive "$pad" planPad -only-testing:GlossUITests/GlossUITests/testPlanAnswer
      else
        drive "$phone" "plan$scenario" "-only-testing:GlossUITests/GlossUITests/testPlan$scenario"
      fi
      kill "$provider" && wait "$provider" || true
    done
    # Keep account tests and raw logs private. Only the local fixture uses the plan prefix.
    mkdir -p "$out/shots"
    if [[ -f "$out/test-local/00-welcome.png" ]]; then
      cp "$out/test-local/00-welcome.png" "$out/shots/"
    fi
    for proof in "$out/test-local"/{pad-,}plan-*.png "$out/test-local"/planAnswer.mp4; do
      if [[ -f "$proof" ]]; then cp "$proof" "$out/shots/"; fi
    done
    exit "$ok"
    ;;
  archive)
    # No key and no certificate here: the build scripts never see them.
    : "${BUILD:?Set a build number higher than the last upload}"
    xcodebuild archive -project "$project" -scheme App -configuration Release -destination 'generic/platform=iOS' \
      -derivedDataPath "$out/dd" -archivePath "$out/Gloss.xcarchive" CURRENT_PROJECT_VERSION="$BUILD" CODE_SIGNING_ALLOWED=NO -quiet
    app="$out/Gloss.xcarchive/Products/Applications/App.app"
    [[ $(plutil -extract CFBundleIdentifier raw "$app/Info.plist") == "$id" ]]
    [[ $(plutil -extract CFBundleVersion raw "$app/Info.plist") == "$BUILD" ]]
    [[ -f "$app/PrivacyInfo.xcprivacy" && -f "$app/public/index.html" ]]
    if grep -rq 'localhost:8080' "$app/public"; then echo 'This build points at a test server'; exit 1; fi
    ;;
  sign)
    # Signs the archived app with the App Store profile and packs the IPA.
    : "${PROFILE:?Set the path of the App Store profile}" "${KEYCHAIN:?Set the keychain that holds the Apple Distribution certificate}"
    rm -rf "$out/ipa"; mkdir -p "$out/ipa/Payload"
    app="$out/ipa/Payload/App.app"
    ditto "$out/Gloss.xcarchive/Products/Applications/App.app" "$app"
    [[ ! -e "$app/PlugIns" && ! -e "$app/Extensions" ]] || { echo "An app extension needs its own profile"; exit 1; }
    security cms -D -i "$PROFILE" -o "$out/ipa/profile.plist"
    [[ $(plutil -extract Entitlements.application-identifier raw "$out/ipa/profile.plist") == "$team.$id" ]] || { echo "The profile is for another app"; exit 1; }
    # Only what a plain profile grants. A new right (push, app groups) needs a new profile.
    rights="$out/ipa/app.entitlements"
    plutil -create xml1 "$rights"
    plutil -insert application-identifier -string "$team.$id" "$rights"
    plutil -insert 'com\.apple\.developer\.team-identifier' -string "$team" "$rights"
    plutil -insert get-task-allow -bool false "$rights"
    plutil -insert beta-reports-active -bool true "$rights"
    cp "$PROFILE" "$app/embedded.mobileprovision"
    who=$(security find-identity -v -p codesigning "$KEYCHAIN" | awk '/Apple Distribution/ {print $2; exit}')
    [[ -n "$who" ]] || { echo "No Apple Distribution certificate in the keychain"; exit 1; }
    sign=(codesign --force --timestamp --generate-entitlement-der --keychain "$KEYCHAIN" --sign "$who")
    for item in "$app"/Frameworks/*; do [[ ! -e "$item" ]] || "${sign[@]}" "$item"; done
    "${sign[@]}" --entitlements "$rights" "$app"
    codesign --verify --deep --strict "$app"
    codesign -dv --verbose=4 "$app" 2>&1 | grep -Fx "TeamIdentifier=$team"
    (cd "$out/ipa" && ditto -c -k --norsrc --keepParent Payload Gloss.ipa)
    ;;
  upload)
    : "${KEY_DIR:?Set the folder that holds AuthKey_<id>.p8}"
    for action in --validate-app --upload-app; do
      API_PRIVATE_KEYS_DIR="$KEY_DIR" xcrun altool "$action" --type ios --file "$out/ipa/Gloss.ipa" --apiKey "$APPLE_API_KEY_ID" --apiIssuer "$APPLE_API_ISSUER"
    done
    ;;
  *) echo 'Use web, check, archive, sign or upload' >&2; exit 2 ;;
esac
