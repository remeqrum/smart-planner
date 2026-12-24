/** Text for spreadsheets: a byte order mark, so Excel reads UTF-8, and the separator Excel expects. */

/** Where decimals are written with a comma, Excel separates columns with a semicolon. */
export function csvSeparator(locale?: string): "," | ";" {
  return new Intl.NumberFormat(locale).format(1.5).includes(",") ? ";" : ",";
}

function cell(value: string | number, separator: string): string {
  // Where the separator is a semicolon, decimals have a comma: Excel reads 2.5 as a date there.
  let text = typeof value === "number" && separator === ";" ? String(value).replace(".", ",") : String(value);
  // Excel runs cells that look like formulas. Text pasted into a task must not do that.
  if (typeof value === "string" && /^([=@\t\r]|[+-]\S*[(!|])/.test(text)) text = `'${text}`;
  return text.includes(separator) || /["\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(rows: (string | number)[][], separator = csvSeparator()): string {
  return `\uFEFF${rows.map((row) => row.map((value) => cell(value, separator)).join(separator)).join("\r\n")}\r\n`;
}
