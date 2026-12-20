import test from "node:test";
import assert from "node:assert/strict";
import {
  buildHayagrivaYaml,
  cleanUrl,
  formatLocalDate,
  formatYamlString,
  generateCitationKey,
  normalizeDate,
  parseAuthors,
  sanitizeCitationKey,
} from "../lib/hayagriva.js";

test("cleanUrl strips tracking params while preserving functional params", () => {
  const input =
    "https://example.com/article?id=42&utm_source=twitter&utm_medium=social&fbclid=abc#section-1";
  assert.equal(cleanUrl(input), "https://example.com/article?id=42#section-1");
});

test("normalizeDate handles ISO, slash, year-month, year-only, and English dates", () => {
  assert.equal(normalizeDate("2026-12-16T09:20:10+09:00"), "2026-12-16");
  assert.equal(normalizeDate("2025/5/3"), "2025-05-03");
  assert.equal(normalizeDate("2024-09"), "2024-09");
  assert.equal(normalizeDate("2023"), "2023");
  assert.equal(normalizeDate("May 5, 2025"), "2025-05-05");
  assert.equal(normalizeDate("invalid-date"), "");
});

test("formatLocalDate uses the local calendar date for the access date", () => {
  assert.equal(formatLocalDate(new Date(2026, 0, 1, 0, 30)), "2026-01-01");
  assert.equal(formatLocalDate(new Date(2026, 11, 31, 23, 30)), "2026-12-31");
});

test("formatYamlString quotes strings with YAML special syntax", () => {
  assert.equal(formatYamlString("Simple Title"), "Simple Title");
  assert.equal(formatYamlString("Typst: A Modern Typesetter"), '"Typst: A Modern Typesetter"');
  assert.equal(formatYamlString('He said "hi"'), '"He said \\"hi\\""');
  assert.equal(formatYamlString("2026-01-01"), '"2026-01-01"');
  assert.equal(formatYamlString("true"), '"true"');
});

test("generateCitationKey produces clean Typst-safe keys for people, orgs, and Japanese pages", () => {
  const personKey = generateCitationKey({
    authors: ["Jane Doe"],
    date: "2026-05-10",
    title: "Building Modern Web Extensions",
    url: "https://example.com/posts/web-ext",
  });
  assert.equal(personKey, "doe-2026-building-modern");

  const orgKey = generateCitationKey({
    authors: ["Typst Team"],
    date: "2026-06-15",
    title: "Bibliography",
    url: "https://typst.app/docs/reference/model/bibliography/",
  });
  assert.equal(orgKey, "typst-2026-bibliography");

  const jpKey = generateCitationKey({
    authors: ["山田 太郎"],
    date: "2025-11-01",
    title: "Typst入門ガイド",
    url: "https://zenn.dev/taro/articles/typst-guide",
  });
  assert.equal(jpKey, "zenn-2025-typst");
});

test("parseAuthors splits newline and semicolon delimited authors", () => {
  assert.deepEqual(parseAuthors("Alice Smith\nBob Jones; Carol"), [
    "Alice Smith",
    "Bob Jones",
    "Carol",
  ]);
});

test("sanitizeCitationKey falls back to web-ref for empty or non-ASCII strings", () => {
  assert.equal(sanitizeCitationKey("日本語のみ"), "web-ref");
  assert.equal(sanitizeCitationKey("My_Key 2026!"), "my_key-2026");
});

test("buildHayagrivaYaml builds a full web entry with access date and parent", () => {
  const yaml = buildHayagrivaYaml({
    key: "typst-2026-bibliography",
    type: "web",
    title: "Bibliography: Reference Guide",
    authors: ["Typst Team"],
    date: "2026-06-15",
    url: "https://typst.app/docs/reference/model/bibliography/",
    includeAccessDate: true,
    accessDate: "2026-12-16",
    parentTitle: "Typst Documentation",
    parentType: "web",
  });

  assert.equal(
    yaml,
    [
      "typst-2026-bibliography:",
      "  type: web",
      '  title: "Bibliography: Reference Guide"',
      "  author: Typst Team",
      "  date: 2026-06-15",
      "  url:",
      "    value: https://typst.app/docs/reference/model/bibliography/",
      "    date: 2026-12-16",
      "  parent:",
      "    type: web",
      "    title: Typst Documentation",
      "",
    ].join("\n")
  );
});

test("buildHayagrivaYaml supports multiple authors, serial-number, and no access date", () => {
  const yaml = buildHayagrivaYaml({
    key: "vaswani-2017",
    type: "article",
    title: "Attention Is All You Need",
    authors: ["Ashish Vaswani", "Noam Shazeer"],
    date: "2017-06-12",
    url: "https://arxiv.org/abs/1706.03762",
    includeAccessDate: false,
    doi: "10.48550/arXiv.1706.03762",
    arxiv: "1706.03762",
  });

  assert.equal(
    yaml,
    [
      "vaswani-2017:",
      "  type: article",
      "  title: Attention Is All You Need",
      "  author:",
      "    - Ashish Vaswani",
      "    - Noam Shazeer",
      "  date: 2017-06-12",
      "  url: https://arxiv.org/abs/1706.03762",
      "  serial-number:",
      '    doi: "10.48550/arXiv.1706.03762"',
      '    arxiv: "1706.03762"',
      "",
    ].join("\n")
  );
});
