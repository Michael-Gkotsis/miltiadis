//! Self-test checksum, native build (M0 plan 4.2, 10.3). The start-up self-test (T12) checks the Wasm
//! export against the 4,096-word row; this test pins the routine to the plan's table before any
//! module is built.

use tk_core::checksum_u16;

/// Word `i` of the test region (M0 plan 10.3): `(i * 40,503 + 12,345) mod 65,536`.
fn test_words(count: u32) -> Vec<u16> {
    (0..count)
        .map(|i| ((u64::from(i) * 40_503 + 12_345) % 65_536) as u16)
        .collect()
}

/// Guard: `hot:detmath`. Expected values: the M0 plan 10.3 table, computed by an independent script and
/// checked again with Python on 11 Dec 2026.
#[test]
fn checksum_u16_gives_every_known_answer_of_the_plan() {
    let words = test_words(1_048_576);
    assert_eq!(
        &words[..4],
        &[0x3039, 0xCE70, 0x6CA7, 0x0ADE],
        "test region generator"
    );
    let rows: [(&str, &[u16], u32); 5] = [
        ("no words", &[], 0x811C_9DC5),
        ("[1]", &[1], 0xA877_E869),
        ("[0, 1, 2, 3]", &[0, 1, 2, 3], 0x8687_7214),
        ("first 4,096 test words", &words[..4096], 0xF509_5794),
        ("all 1,048,576 test words", &words, 0xBAC0_8F51),
    ];
    let failures: Vec<String> = rows
        .iter()
        .filter_map(|&(name, input, want)| {
            let got = checksum_u16(input);
            (got != want).then(|| format!("{name}: expected {want:#010X}, got {got:#010X}"))
        })
        .collect();
    assert!(failures.is_empty(), "failing rows:\n{}", failures.join("\n"));
}
