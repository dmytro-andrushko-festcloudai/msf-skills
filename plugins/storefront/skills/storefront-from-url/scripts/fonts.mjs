const LARGEST = 5 * 1024 * 1024;
const KINDS = { wOF2: 'woff2', wOFF: 'woff', OTTO: 'otf', '\0\x01\0\0': 'ttf', true: 'ttf' };

/** What a font file is by its first bytes; null for anything else and for a file too large to use. */
export const fontKind = (data) => (data.length > LARGEST ? null : KINDS[data.subarray(0, 4).toString('latin1')] ?? null);
