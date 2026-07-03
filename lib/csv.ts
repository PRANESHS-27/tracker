/* ---------------------------------------------------------------------------
 * CSV serializer + browser download helper
 * ---------------------------------------------------------------------------
 * Hand-rolled, zero-dependency RFC 4180-compliant CSV writer. We don't use
 * a library (papaparse, etc.) because the rules are simple, the data is
 * already in memory, and shipping a 50kB dependency for ~30 lines of code
 * isn't worth it.
 *
 * What the spec says we need:
 *   - Cells with commas, double-quotes, or newlines must be wrapped in
 *     double-quotes.
 *   - Double-quotes inside cells are escaped by doubling them.
 *   - Lines are separated by CRLF.
 *   - The first line is the header row.
 *
 * We additionally prepend a UTF-8 BOM (`﻿`) so Excel correctly
 * detects the encoding for non-ASCII notes (₹, café, etc.). Most modern
 * editors tolerate or ignore the BOM; a few old text editors show it as
 * a stray character. The trade-off is worth it because the target user
 * is on Excel, not a 1990s text editor.
 *
 * The `downloadCsv` helper uses the standard browser download pattern:
 * a Blob, a temporary <a download>, a click, and a delayed URL.revoke.
 * Defer the revoke by ~1s so Safari has time to actually start the
 * download before the object URL is invalidated.
 * ---------------------------------------------------------------------------
 */

const BOM = "﻿";

function toCsvCell(value: unknown): string {
  if (value == null) return "";
  const s = String(value);
  // RFC 4180: quote if the cell contains a comma, a double-quote, a
  // carriage return, or a line feed. Doubling any embedded quotes.
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function serializeCsv(headers: string[], rows: unknown[][]): string {
  const lines: string[] = [headers.map(toCsvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(toCsvCell).join(","));
  }
  // CRLF per the spec. Joining with \n first then a global replace is
  // equivalent and matches what every other CSV writer does.
  return BOM + lines.join("\r\n") + "\r\n";
}

export function downloadCsv(filename: string, csv: string) {
  if (typeof window === "undefined") return;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  // The anchor must be in the DOM for Firefox to honor the click.
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Defer revoke so Safari has time to read the blob before the URL
  // is invalidated. 1 second is overkill but safe; 0 would race.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
