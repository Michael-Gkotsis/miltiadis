//! The dependency rules of the cargo workspace, read from `cargo metadata` (M0 plan 2.3, 11.4).

use kernels_check::json::{self, Value};
use std::process::Command;

/// Crates that end up in the shipped module.
const SHIPPED: [&str; 3] = ["tk-core", "sk-core", "kernels-wasm"];

/// Guard: `security`. Shipped kernel crates depend only on crates of this workspace (by path), and
/// `kernels-check` takes third-party crates as dev-dependencies only, so no third-party code reaches
/// the module or the installer. Expected: the rule of M0 plan 11.4.
#[test]
fn shipped_kernel_crates_have_no_third_party_dependencies() {
    let cargo = std::env::var("CARGO").unwrap_or_else(|_| "cargo".to_owned());
    let manifest = concat!(env!("CARGO_MANIFEST_DIR"), "/../../Cargo.toml");
    let output = Command::new(cargo)
        .args([
            "metadata",
            "--format-version",
            "1",
            "--no-deps",
            "--locked",
            "--offline",
            "--manifest-path",
        ])
        .arg(manifest)
        .output()
        .expect("cargo metadata runs");
    assert!(
        output.status.success(),
        "cargo metadata failed: {}",
        String::from_utf8_lossy(&output.stderr)
    );
    let doc = json::parse(&String::from_utf8(output.stdout).expect("UTF-8")).expect("metadata parses");
    let packages = doc.get("packages").and_then(Value::as_array).expect("packages");

    let mut seen = Vec::new();
    let mut failures = Vec::new();
    for package in packages {
        let name = package.get("name").and_then(Value::as_str).expect("name");
        seen.push(name.to_owned());
        for dep in package
            .get("dependencies")
            .and_then(Value::as_array)
            .expect("dependencies")
        {
            let dep_name = dep.get("name").and_then(Value::as_str).unwrap_or("?");
            let in_workspace = dep.get("path").and_then(Value::as_str).is_some();
            let dev_only = dep.get("kind").and_then(Value::as_str) == Some("dev");
            let allowed = if SHIPPED.contains(&name) {
                in_workspace && !dev_only
            } else {
                in_workspace || dev_only
            };
            if !allowed {
                failures.push(format!("{name} -> {dep_name}"));
            }
        }
    }
    seen.sort();
    assert_eq!(
        seen,
        ["kernels-check", "kernels-wasm", "sk-core", "tk-core"],
        "workspace members"
    );
    assert!(
        failures.is_empty(),
        "dependencies against the rule:\n{}",
        failures.join("\n")
    );
}
