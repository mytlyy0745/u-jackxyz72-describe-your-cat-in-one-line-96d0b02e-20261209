// Entry for make.fun "Describe Your Cat in One Line"
// (u-jackxyz72-describe-your-cat-in-one-line-96d0b02e).
//
// The description is in entry.txt next to this file: one line that
// carries the whole cat — how it looks, how it acts, what it has done.
// This program copies it byte for byte to $MAKEFUN_OUTPUT_DIR/entry.txt
// (default /output/entry.txt), after checking the gate: valid UTF-8,
// 1-200 characters, a single line, not blank. No randomness, no network,
// so every run writes the same bytes.
//
// v2: the output folder is made before the write and checked to be a
// real directory, so a bad output path fails here with a clear message
// instead of dying inside the write call.
// v3: the gate is one named function, checkGate(), called on the text
// before any output work and again on the exact bytes just before the
// write, so a violation fails fast with its rule named and nothing can
// slip through between the first check and the write.
// v4: pipeline overview — read entry.txt as bytes, strict UTF-8 decode,
// round-trip guard (re-encode must reproduce the stored bytes), gate on
// the text, resolve the output directory, create and verify the output
// folder, gate again on the exact bytes, write the raw bytes unchanged,
// read back and compare byte for byte. The guard and the comments are
// the only v4 changes; the entry text and the output bytes are untouched.

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_CHARS = 200;

const root = dirname(fileURLToPath(import.meta.url));
const catFile = join(root, "entry.txt");

function bail(message: string): never {
  console.error(`entry failed: ${message}`);
  process.exit(1);
}

// v3: all gate rules in one named function, each naming the rule it
// enforces, so a bad line fails fast and says exactly what broke.
function checkGate(text: string): void {
  if (text.length === 0) bail("rule empty-entry: entry is empty");
  if (text.length > MAX_CHARS) {
    bail(`rule max-chars: entry is ${text.length} characters, over the ${MAX_CHARS} cap`);
  }
  if (text.trim().length === 0) bail("rule whitespace-only: entry is only white space");
  if (text.includes("\n") || text.includes("\r")) {
    bail("rule single-line: entry must be a single line with no newline in it");
  }
  if (text !== text.trim()) {
    bail("rule no-surrounding-whitespace: entry has leading or trailing white space");
  }
}

// Read the stored line and demand strict UTF-8: the gate counts
// characters, so undecodable bytes must never reach the output.
const bytes = readFileSync(catFile);
let line: string;
try {
  line = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
} catch {
  bail("rule valid-utf8: entry.txt is not valid UTF-8");
}

// v4: round-trip guard — re-encoding the decoded text must reproduce the
// exact stored bytes. Decoding cleanly is not enough on its own: a
// decoder can normalise some inputs (a leading byte-order mark becomes
// U+FEFF, which the whitespace rule would then trim away), so the bytes
// that reach the gate must be proven to be the bytes that were stored.
// This never changes the output; it only refuses to proceed when decode
// and encode disagree, before anything is written.
if (!bytes.equals(Buffer.from(line, "utf-8"))) {
  bail("rule utf8-round-trip: entry.txt does not round-trip through UTF-8 decode/encode");
}

// Gate, enforced before any output work starts.
checkGate(line);

// Decide where the graded file goes. An empty MAKEFUN_OUTPUT_DIR is a
// mistake: fail loudly instead of writing somewhere unexpected.
const envOut = process.env.MAKEFUN_OUTPUT_DIR;
if (envOut !== undefined && envOut.trim() === "") {
  bail("MAKEFUN_OUTPUT_DIR is set but empty");
}
const outDir = envOut ?? "/output";
const outPath = join(outDir, "entry.txt");

// v2: create the parent folder, then prove it exists and is a directory
// before writing, so a broken path cannot leave a half-written entry.
const parent = dirname(outPath);
mkdirSync(parent, { recursive: true });
if (!existsSync(parent)) bail(`output folder ${parent} missing after creation`);
if (!statSync(parent).isDirectory()) bail(`output path ${parent} is not a directory`);

// v3: re-check the gate on the exact bytes about to be written,
// immediately before writing, so nothing can slip through between
// the first check and the write.
checkGate(new TextDecoder("utf-8", { fatal: true }).decode(bytes));

writeFileSync(outPath, bytes);

// Read back the written file and confirm it matches entry.txt exactly.
const written = readFileSync(outPath);
if (!written.equals(bytes)) bail("written output differs from entry.txt");

console.log(`ok: wrote ${bytes.length} bytes (${line.length} chars) to ${outPath}`);
