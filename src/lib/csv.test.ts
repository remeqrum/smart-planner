import { expect, it } from "vitest";
import { csvSeparator, toCsv } from "./csv";

it("quotes only what needs quotes", () => {
  expect(toCsv([["Название", "n"], ['Книга "Дом"; том 1', 2], ["a,b", "две\nстроки"]], ";")).toBe('\uFEFFНазвание;n\r\n"Книга ""Дом""; том 1";2\r\na,b;"две\nстроки"\r\n');
});

it("does not let text run as a formula", () => {
  expect(toCsv([["=1+1", "-5 кг", "+cmd|' /C calc'!A0", -5]], ";")).toBe("\uFEFF'=1+1;-5 кг;'+cmd|' /C calc'!A0;-5\r\n");
});

it("writes decimals the way the spreadsheet reads them", () => {
  expect(toCsv([[2.5, "2.5"]], ";")).toBe("\uFEFF2,5;2.5\r\n");
  expect(toCsv([[2.5]], ",")).toBe("\uFEFF2.5\r\n");
});

it("follows the locale", () => {
  expect(csvSeparator("ru")).toBe(";");
  expect(csvSeparator("en-US")).toBe(",");
});
