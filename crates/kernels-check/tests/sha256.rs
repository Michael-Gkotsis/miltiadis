//! SHA-256 kernel, native build: the shared known-answer vectors and the split property
//! (M0 plan 10.3; R4 WASM-24). The same `vectors/sha256.json` is read by Vitest for the TypeScript
//! and Wasm implementations (T08, T12).

use kernels_check::json::{self, Value};
use kernels_check::sha256::Sha256;
use proptest::prelude::*;
use proptest::test_runner::{Config, RngSeed, TestRunner};

const VECTORS: &str = include_str!("../vectors/sha256.json");

/// Builds the input of a `generator` case: `{ "pattern": "i*A+B", "bytes": n }` gives byte `i` equal to
/// `(i * A + B) mod 256` (M0 plan 3.9).
fn generate(generator: &Value) -> Result<Vec<u8>, String> {
    let pattern = generator
        .get("pattern")
        .and_then(Value::as_str)
        .ok_or("generator without pattern")?;
    let bytes = generator
        .get("bytes")
        .and_then(Value::as_int)
        .ok_or("generator without bytes")?;
    let (a, b) = pattern
        .strip_prefix("i*")
        .and_then(|rest| rest.split_once('+'))
        .and_then(|(a, b)| Some((a.parse::<u64>().ok()?, b.parse::<u64>().ok()?)))
        .ok_or_else(|| format!("pattern {pattern:?} is not of the form i*A+B"))?;
    let count = u64::try_from(bytes).map_err(|_| "negative byte count")?;
    Ok((0..count).map(|i| ((i * a + b) % 256) as u8).collect())
}

fn from_hex(hex: &str) -> Result<Vec<u8>, String> {
    if !hex.len().is_multiple_of(2) {
        return Err(format!("odd-length hex {hex:?}"));
    }
    (0..hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).map_err(|e| format!("bad hex: {e}")))
        .collect()
}

fn to_hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Guard: `hot:detmath`. Every row of the shared vector file, with soft assertions that name each
/// failing row. Expected values: the published FIPS 180-4 vectors, and for the pattern and golden rows
/// the M0 plan 10.3 table, computed by an independent script and checked again with Python `hashlib`.
#[test]
fn sha256_kernel_gives_every_known_answer_of_the_shared_vector_file() {
    let doc = json::parse(VECTORS).expect("vectors/sha256.json parses");
    assert_eq!(doc.get("kind").and_then(Value::as_str), Some("kat-sha256"));
    assert_eq!(doc.get("schemaVersion").and_then(Value::as_int), Some(1));
    let cases = doc
        .get("cases")
        .and_then(Value::as_array)
        .expect("cases is an array");
    assert!(!cases.is_empty(), "the vector file has no cases");

    let mut failures = Vec::new();
    for case in cases {
        let name = case.get("name").and_then(Value::as_str).unwrap_or("<unnamed>");
        let input = match (
            case.get("inputHex").and_then(Value::as_str),
            case.get("generator"),
        ) {
            (Some(hex), None) => from_hex(hex),
            (None, Some(generator)) => generate(generator),
            _ => Err("needs exactly one of inputHex and generator".to_owned()),
        };
        let expected = case.get("sha256Hex").and_then(Value::as_str);
        match (input, expected) {
            (Ok(bytes), Some(want)) => {
                let got = to_hex(&Sha256::digest(&bytes));
                if got != want {
                    failures.push(format!("{name}: expected {want}, got {got}"));
                }
            }
            (Err(e), _) => failures.push(format!("{name}: {e}")),
            (_, None) => failures.push(format!("{name}: no sha256Hex")),
        }
    }
    assert!(failures.is_empty(), "failing rows:\n{}", failures.join("\n"));
}

/// Property-test settings of the pull-request tier: 100 cases and a fixed seed (test-strategy C8).
/// `PROPTEST_CASES` and `PROPTEST_RNG_SEED` override them, so the nightly run takes 10,000 cases
/// with a fresh seed. A failing seed becomes a vector-file row (IMP-02), not a regression file.
fn property_config() -> Config {
    let mut config = Config {
        failure_persistence: None,
        ..Config::default()
    };
    if std::env::var_os("PROPTEST_CASES").is_none() {
        config.cases = 100;
    }
    if std::env::var_os("PROPTEST_RNG_SEED").is_none() {
        config.rng_seed = RngSeed::Fixed(0x5EED_0001);
    }
    config
}

/// Guard: `hot:detmath`. Law: the digest of a message does not depend on how it is fed to the block
/// kernel. Inputs of 0 to 8,191 bytes (the parity range of M0 plan 10.3), split at up to eight random
/// points; the one-piece digest is the expected value.
#[test]
fn sha256_digest_is_the_same_for_every_split_of_the_input() {
    let strategy = (
        proptest::collection::vec(any::<u8>(), 0..8192),
        proptest::collection::vec(any::<usize>(), 0..8),
    );
    TestRunner::new(property_config())
        .run(&strategy, |(input, cuts)| {
            let mut points: Vec<usize> = cuts.iter().map(|c| c % (input.len() + 1)).collect();
            points.sort_unstable();
            let mut hasher = Sha256::default();
            let mut start = 0;
            for &p in points.iter().chain(std::iter::once(&input.len())) {
                hasher.update(&input[start..p]);
                start = p;
            }
            prop_assert_eq!(hasher.finish(), Sha256::digest(&input));
            Ok(())
        })
        .unwrap();
}
