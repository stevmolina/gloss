#!/bin/bash
# Builds the Mac app. GitHub runs it from .github/workflows/mac.yml on a Mac; `web` also works on Linux.
#   web      the reader's files for the Mac app, in dist-mac
#   release  the app for Apple silicon and Intel, in build-mac
#   test     the app the checks drive: Apple silicon, a way to look into the page, and a server on this computer
set -euo pipefail
cd "$(dirname "$0")/.."
out="$PWD/build-mac"
cli=(npx -y @tauri-apps/cli@2.13.1)
modules() { [[ -d node_modules/esbuild ]] || npx -y pnpm@10 install --frozen-lockfile; }
icons() {
  mkdir -p "$out"
  swift scripts/mac-icon.swift ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png "$out/icon.png"
  (cd mac && "${cli[@]}" icon "$out/icon.png" -o icons)
}
case "${1:-}" in
  web)
    modules
    node build.mjs mac
    ;;
  release)
    modules; icons
    # Nothing from the environment may point a release at a test server or open it to the checks.
    unset GLOSS_API DRIVE
    node build.mjs mac
    rustup target add aarch64-apple-darwin x86_64-apple-darwin
    (cd mac && "${cli[@]}" build --target universal-apple-darwin --bundles app)
    rm -rf "$out/Gloss.app"
    ditto mac/target/universal-apple-darwin/release/bundle/macos/Gloss.app "$out/Gloss.app"
    bin="$out/Gloss.app/Contents/MacOS/gloss"
    if grep -q 'drive_done\|19191' "$bin"; then echo 'A release holds test code'; exit 1; fi
    if grep -rq 'localhost:8080' "$out/Gloss.app/Contents/Resources/web"; then echo 'This build points at a test server'; exit 1; fi
    codesign --verify --deep --strict "$out/Gloss.app"
    codesign -d --entitlements - "$out/Gloss.app"
    codesign -dv "$out/Gloss.app"
    lipo -info "$bin"
    (cd "$out" && rm -f Gloss-mac.zip && ditto -c -k --keepParent Gloss.app Gloss-mac.zip)
    ;;
  test)
    modules; icons
    DRIVE=1 GLOSS_API=http://localhost:8080/api/ai node build.mjs mac
    # Only this throwaway build may use http, and only to this computer.
    cp mac/Info.plist mac/Info.test.plist
    /usr/libexec/PlistBuddy -c 'Add :NSAppTransportSecurity dict' -c 'Add :NSAppTransportSecurity:NSAllowsLocalNetworking bool true' mac/Info.test.plist
    (cd mac && "${cli[@]}" build --features drive --bundles app --config '{"bundle":{"macOS":{"infoPlist":"Info.test.plist"}}}')
    rm -rf "$out/test" && mkdir -p "$out/test"
    ditto mac/target/release/bundle/macos/Gloss.app "$out/test/Gloss.app"
    xcrun swiftc -O -o "$out/test/input" test/mac/input.swift
    (cd "$out/test" && rm -f ../test-app.zip && ditto -c -k . ../test-app.zip)
    ;;
  *) echo 'Use web, release or test' >&2; exit 2 ;;
esac
