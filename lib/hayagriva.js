/**
 * Hayagriva YAML formatting and normalization utilities.
 * Follows Typst Hayagriva YAML specification:
 * https://github.com/typst/hayagriva/blob/main/docs/file-format.md
 */

const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "dclid",
  "msclkid",
  "mc_cid",
  "mc_eid",
  "yclid",
  "_ga",
  "_gl",
]);

const ORG_SUFFIXES = new Set([
  "team",
  "inc",
  "corp",
  "corporation",
  "llc",
  "ltd",
  "foundation",
  "org",
  "organization",
  "project",
  "developers",
  "contributors",
  "community",
  "docs",
  "official",
  "labs",
  "studio",
]);

/**
 * Strip common tracking query parameters from a URL while preserving functional params.
 * @param {string} rawUrl
 * @returns {string}
 */
export function cleanUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  try {
    const parsed = new URL(rawUrl);
    for (const key of [...parsed.searchParams.keys()]) {
      const lower = key.toLowerCase();
      if (lower.startsWith("utm_") || TRACKING_PARAMS.has(lower)) {
        parsed.searchParams.delete(key);
      }
    }
    return parsed.toString();
  } catch {
    return rawUrl.trim();
  }
}

/**
 * Format a Date object as local YYYY-MM-DD.
 * @param {Date} [date]
 * @returns {string}
 */
export function formatLocalDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Normalize various date strings into Hayagriva-compatible ISO 8601 (YYYY-MM-DD, YYYY-MM, or YYYY).
 * Returns empty string if unrecognized.
 * @param {string} raw
 * @returns {string}
 */
export function normalizeDate(raw) {
  if (!raw || typeof raw !== "string") return "";
  const s = raw.trim();
  if (!s) return "";

  const ymd = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (ymd) {
    const year = ymd[1];
    const month = ymd[2].padStart(2, "0");
    const day = ymd[3].padStart(2, "0");
    if (Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= 31) {
      return `${year}-${month}-${day}`;
    }
  }

  const ym = s.match(/^(\d{4})[-/.](\d{1,2})$/);
  if (ym) {
    const year = ym[1];
    const month = ym[2].padStart(2, "0");
    if (Number(month) >= 1 && Number(month) <= 12) {
      return `${year}-${month}`;
    }
  }

  const yOnly = s.match(/^(\d{4})$/);
  if (yOnly) {
    return yOnly[1];
  }

  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    // Date.parse reads a timezone-less date such as "May 5, 2025" as local
    // midnight, so the date must be read back in local time too; reading it
    // in UTC shifts it a day earlier east of UTC.
    const d = new Date(parsed);
    const year = d.getFullYear();
    if (year >= 1000 && year <= 2999) {
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
  }

  return "";
}

/**
 * Parse author input text (newline or semicolon-separated) into a clean array of author names.
 * @param {string | string[]} input
 * @returns {string[]}
 */
export function parseAuthors(input) {
  if (Array.isArray(input)) {
    return input.map((a) => String(a).trim()).filter(Boolean);
  }
  if (typeof input !== "string") return [];
  return input
    .split(/\r?\n|;|、/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Sanitize a citation key so it is valid in both YAML and Typst `@label` syntax.
 * @param {string} raw
 * @returns {string}
 */
export function sanitizeCitationKey(raw) {
  const cleaned = String(raw || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "");
  return cleaned || "web-ref";
}

/**
 * Extract the best leading token from an author string (surname for people, leading name for orgs).
 * @param {string} author
 * @returns {string}
 */
function extractAuthorToken(author) {
  if (author.includes(",")) {
    return author.split(",")[0].trim();
  }
  const tokens = author.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return "";
  if (tokens.length === 1) return tokens[0];
  const lastClean = tokens[tokens.length - 1].toLowerCase().replace(/[^a-z0-9]/g, "");
  if (ORG_SUFFIXES.has(lastClean)) {
    return tokens[0];
  }
  return tokens[tokens.length - 1];
}

/**
 * Generate a readable default citation key from metadata.
 * @param {{ authors?: string[], title?: string, url?: string, date?: string, siteName?: string }} meta
 * @returns {string}
 */
export function generateCitationKey(meta) {
  const parts = [];

  const authors = parseAuthors(meta.authors || []);
  let lead = "";
  if (authors.length > 0) {
    const token = extractAuthorToken(authors[0]);
    lead = sanitizeCitationKey(token);
    if (lead === "web-ref") lead = "";
  }

  if (!lead && meta.url) {
    try {
      const host = new URL(meta.url).hostname.replace(/^www\./i, "");
      const domainPart = host.split(".")[0];
      lead = sanitizeCitationKey(domainPart);
    } catch {
      // ignore invalid URL
    }
  }

  if (lead) parts.push(lead);

  const normDate = normalizeDate(meta.date || "");
  if (normDate) {
    parts.push(normDate.slice(0, 4));
  }

  const asciiTitleWords = String(meta.title || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 1 && !["the", "and", "for", "with", "from", "that", "this"].includes(w))
    .slice(0, 2);

  if (asciiTitleWords.length > 0) {
    parts.push(asciiTitleWords.join("-"));
  } else if (meta.url) {
    try {
      const segs = new URL(meta.url)
        .pathname.split("/")
        .map((s) => s.replace(/[^a-zA-Z0-9-]+/g, ""))
        .filter((s) => s.length >= 2);
      if (segs.length > 0) {
        parts.push(sanitizeCitationKey(segs[segs.length - 1]).slice(0, 20));
      }
    } catch {
      // ignore
    }
  }

  return sanitizeCitationKey(parts.join("-")).slice(0, 48);
}

/**
 * Quote a YAML scalar string safely when needed.
 * @param {string} value
 * @returns {string}
 */
export function formatYamlString(value) {
  const s = String(value ?? "").replace(/\r?\n/g, " ").trim();
  if (s === "") return '""';

  const needsQuoting =
    /^[\s"'#&*!|>%@`?,[\]{}\-:]/.test(s) ||
    /[\s]$/.test(s) ||
    /:\s/.test(s) ||
    /:\s*$/.test(s) ||
    /\s#/.test(s) ||
    /["\\]/.test(s) ||
    /^(true|false|yes|no|on|off|null|~)$/i.test(s) ||
    /^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(s) ||
    /^\d{4}-\d{2}(-\d{2})?/.test(s);

  if (!needsQuoting) {
    return s;
  }

  const escaped = s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `"${escaped}"`;
}

/**
 * Always wrap a string in double quotes for identifier fields like DOI/arXiv.
 * @param {string} value
 * @returns {string}
 */
function quoteYamlString(value) {
  const s = String(value ?? "").replace(/\r?\n/g, " ").trim();
  const escaped = s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `"${escaped}"`;
}

/**
 * Build a Hayagriva YAML entry string from structured citation fields.
 * @param {{
 *   key: string,
 *   type?: string,
 *   title?: string,
 *   authors?: string[] | string,
 *   date?: string,
 *   url?: string,
 *   includeAccessDate?: boolean,
 *   accessDate?: string,
 *   parentTitle?: string,
 *   parentType?: string,
 *   doi?: string,
 *   arxiv?: string
 * }} entry
 * @returns {string}
 */
export function buildHayagrivaYaml(entry) {
  const key = sanitizeCitationKey(entry.key);
  const type = (entry.type || "web").trim().toLowerCase();
  const title = (entry.title || "").trim();
  const authors = parseAuthors(entry.authors || []);
  const date = normalizeDate(entry.date || "");
  const url = (entry.url || "").trim();
  const includeAccessDate = entry.includeAccessDate !== false;
  const accessDate = normalizeDate(entry.accessDate || "") || formatLocalDate();
  const parentTitle = (entry.parentTitle || "").trim();
  const parentType = (entry.parentType || "").trim().toLowerCase();
  const doi = (entry.doi || "").trim();
  const arxiv = (entry.arxiv || "").trim();

  const lines = [`${key}:`];
  lines.push(`  type: ${type}`);

  if (title) {
    lines.push(`  title: ${formatYamlString(title)}`);
  }

  if (authors.length === 1) {
    lines.push(`  author: ${formatYamlString(authors[0])}`);
  } else if (authors.length > 1) {
    lines.push("  author:");
    for (const author of authors) {
      lines.push(`    - ${formatYamlString(author)}`);
    }
  }

  if (date) {
    lines.push(`  date: ${date}`);
  }

  if (url) {
    if (includeAccessDate && accessDate) {
      lines.push("  url:");
      lines.push(`    value: ${formatYamlString(url)}`);
      lines.push(`    date: ${accessDate}`);
    } else {
      lines.push(`  url: ${formatYamlString(url)}`);
    }
  }

  if (parentTitle) {
    lines.push("  parent:");
    if (parentType && parentType !== "none") {
      lines.push(`    type: ${parentType}`);
    }
    lines.push(`    title: ${formatYamlString(parentTitle)}`);
  }

  if (doi || arxiv) {
    lines.push("  serial-number:");
    if (doi) {
      lines.push(`    doi: ${quoteYamlString(doi)}`);
    }
    if (arxiv) {
      lines.push(`    arxiv: ${quoteYamlString(arxiv)}`);
    }
  }

  return `${lines.join("\n")}\n`;
}
