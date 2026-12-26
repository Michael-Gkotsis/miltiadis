//! One tile of a JPEG 2000 picture.

use hayro_jpeg2000::{DecodeSettings, DecoderContext, Image};

/// Decodes a codestream that holds one tile and writes its samples, pixel after pixel.
///
/// `bytes_per_sample` is 1 or 2; two bytes are little-endian. Returns `None` for a damaged codestream or one
/// whose size is not that of `out`.
pub fn decode(codestream: &[u8], components: usize, bytes_per_sample: usize, out: &mut [u8]) -> Option<()> {
    let settings = DecodeSettings {
        // A file with a part missing is refused, not filled with something that looks like ground.
        strict: true,
        ..Default::default()
    };
    let channels = u8::try_from(components).ok()?;
    let image = Image::from_codestream(codestream, channels, &settings).ok()?;
    let mut context = DecoderContext::default();
    let decoded = image.decode(&mut context).ok()?;
    let bands = decoded.components();
    let pixel = components.checked_mul(bytes_per_sample)?;
    if bands.len() != components || pixel == 0 || !out.len().is_multiple_of(pixel) {
        return None;
    }
    let pixels = out.len() / pixel;
    let most = if bytes_per_sample == 1 { 255.0 } else { 65_535.0 };
    for (band, component) in bands.iter().enumerate() {
        let samples = component.samples();
        if samples.len() != pixels {
            return None;
        }
        let cells = out.chunks_exact_mut(pixel);
        for (cell, sample) in cells.zip(samples) {
            // Rounding of the wavelets may go past the range of the samples.
            let value = sample.round().clamp(0.0, most) as u16;
            let at = band * bytes_per_sample;
            cell[at..at + bytes_per_sample].copy_from_slice(&value.to_le_bytes()[..bytes_per_sample]);
        }
    }
    Some(())
}
