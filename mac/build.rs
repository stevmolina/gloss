// Compiles the Swift parts (mac/swift, and the files shared with the iPhone app) into the Mac app.
use std::{env, path::PathBuf, process::Command};

fn run(command: &mut Command) -> String {
    let out = command.output().expect("could not start a build tool");
    assert!(out.status.success(), "{:?} failed:\n{}{}", command, String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    String::from_utf8(out.stdout).unwrap().trim().to_string()
}

fn main() {
    let here = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let out = PathBuf::from(env::var("OUT_DIR").unwrap());
    let arch = match env::var("CARGO_CFG_TARGET_ARCH").unwrap().as_str() { "aarch64" => "arm64", other => other }.to_string();
    let target = format!("{arch}-apple-macos14.0");
    let sdk = run(Command::new("xcrun").args(["--sdk", "macosx", "--show-sdk-path"]));
    let shared = here.join("../ios/App/App");
    let files = [
        here.join("swift/Bridge.swift"),
        here.join("swift/Gloss.swift"),
        shared.join("Account.swift"),
        shared.join("ChatPlan.swift"),
        shared.join("Listening.swift"),
    ];
    let shim = here.join("swift/Capacitor.swift");
    for file in files.iter().chain([&shim]) { println!("cargo:rerun-if-changed={}", file.display()); }

    // The stand-in for the model is only for the build the checks drive.
    let flags: &[&str] = if env::var("CARGO_FEATURE_DRIVE").is_ok() { &["-D", "GLOSS_TEST"] } else { &[] };
    let swiftc = || {
        let mut c = Command::new("xcrun");
        c.args(["swiftc", "-swift-version", "5", "-O", "-whole-module-optimization", "-parse-as-library", "-emit-library", "-static", "-target", &target, "-sdk", &sdk]);
        c
    };
    run(swiftc().args(["-module-name", "Capacitor", "-emit-module", "-emit-module-path"]).arg(out.join("Capacitor.swiftmodule")).arg("-o").arg(out.join("libCapacitor.a")).arg(&shim));
    run(swiftc().args(["-module-name", "GlossNative"]).args(flags).arg("-I").arg(&out).arg("-o").arg(out.join("libGlossNative.a")).args(&files));

    println!("cargo:rustc-link-search=native={}", out.display());
    println!("cargo:rustc-link-lib=static=GlossNative");
    println!("cargo:rustc-link-lib=static=Capacitor");
    let toolchain = PathBuf::from(run(Command::new("xcrun").args(["--find", "swiftc"])));
    let libs = toolchain.parent().unwrap().parent().unwrap().join("lib/swift/macosx");
    println!("cargo:rustc-link-search=native={}", libs.display());
    println!("cargo:rustc-link-search=native={sdk}/usr/lib/swift");
    // Swift itself is part of macOS.
    println!("cargo:rustc-link-arg=-Wl,-rpath,/usr/lib/swift");
    for framework in ["AppKit", "AVFAudio", "AuthenticationServices", "MediaPlayer", "Network", "Security", "CryptoKit", "WebKit", "CoreServices"] {
        println!("cargo:rustc-link-lib=framework={framework}");
    }

    tauri_build::build();
}
