/** Text for spreadsheets: a byte order mark, so Excel reads UTF-8, and the separator Excel expects. */

/** Where decimals are written with a comma, Excel separates columns with a semicolon. */
export function csvSeparator(locale?: string): "," | ";" {
  return new Intl.NumberFormat(locale).format(1.5).includes(",") ? ";" : ",";
}

function cell(value: string | number, separator: string): string {
  let text = String(value);
  // Excel runs cells that look like formulas. Text pasted into a task must not do that.
  if (typeof value === "string" && /^([=@\t\r]|[+-]\S*[(!|])/.test(text)) text = `'${text}`;
  return text.includes(separator) || /["\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(rows: (string | number)[][], separator = csvSeparator()): string {
  return `\uFEFF${rows.map((row) => row.map((value) => cell(value, separator)).join(separator)).join("\r\n")}\r\n`;
}
