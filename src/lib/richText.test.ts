import { describe, expect, it } from "vitest";
import { cleanHtml, htmlToText, normalizeLink } from "./richText";

describe("htmlToText", () => {
  it("drops markup and keeps lines", () => {
    expect(htmlToText("<p>Buy <strong>milk</strong></p><ul><li><p>one</p></li><li><p>two</p></li></ul>")).toBe("Buy milk\none\ntwo");
  });

  it("decodes entities once", () => {
    expect(htmlToText("<p>a &lt;b&gt; &amp;amp; c&nbsp;d</p>")).toBe("a <b> &amp; c d");
  });

  it("does not leak link addresses", () => {
    expect(htmlToText('<p><a href="https://example.com/x">site</a></p>')).toBe("site");
  });

  it("treats a document without text as empty", () => {
    expect(cleanHtml("<p></p>")).toBe("");
    expect(cleanHtml("<p>x</p>")).toBe("<p>x</p>");
    expect(cleanHtml("<p></p><ul><li><p>x</p></li></ul><p></p>")).toBe("<p></p><ul><li><p>x</p></li></ul>");
  });
});

describe("normalizeLink", () => {
  it("adds a scheme when it is missing", () => {
    expect(normalizeLink(" example.com/a ")).toBe("https://example.com/a");
    expect(normalizeLink("localhost:3000")).toBe("https://localhost:3000");
    expect(normalizeLink("me@example.com")).toBe("mailto:me@example.com");
    expect(normalizeLink("http://example.com")).toBe("http://example.com");
  });

  it("refuses anything that is not a web, mail or phone link", () => {
    expect(normalizeLink("")).toBeNull();
    expect(normalizeLink("two words")).toBeNull();
    expect(normalizeLink("javascript:alert(1)")).toBeNull();
    expect(normalizeLink("file:///c:/x")).toBeNull();
  });
});
