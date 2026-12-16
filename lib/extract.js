/**
 * Self-contained DOM metadata extractor injected into the active tab
 * via chrome.scripting.executeScript({ func: extractPageMetadata }).
 * Must not reference external closures or imports.
 */
export function extractPageMetadata() {
  const getMeta = (selectors) => {
    for (const selector of selectors) {
      const el = document.querySelector(selector);
      const val = el?.getAttribute("content")?.trim();
      if (val) return val;
    }
    return "";
  };

  const getAllMeta = (selectors) => {
    const results = [];
    for (const selector of selectors) {
      document.querySelectorAll(selector).forEach((el) => {
        const val = el.getAttribute("content")?.trim();
        if (val && !results.includes(val)) results.push(val);
      });
    }
    return results;
  };

  // Parse JSON-LD blocks safely
  const jsonLdItems = [];
  document.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
    try {
      const parsed = JSON.parse(script.textContent || "");
      const pushNode = (node) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) {
          node.forEach(pushNode);
          return;
        }
        if (Array.isArray(node["@graph"])) {
          node["@graph"].forEach(pushNode);
        }
        jsonLdItems.push(node);
      };
      pushNode(parsed);
    } catch {
      // Ignore malformed JSON-LD
    }
  });

  const findJsonLdField = (keys) => {
    for (const item of jsonLdItems) {
      for (const k of keys) {
        if (item[k] !== undefined && item[k] !== null) {
          return item[k];
        }
      }
    }
    return null;
  };

  const extractJsonLdAuthors = () => {
    const raw = findJsonLdField(["author", "creator"]);
    if (!raw) return [];
    const list = Array.isArray(raw) ? raw : [raw];
    const names = [];
    for (const entry of list) {
      if (typeof entry === "string" && entry.trim()) {
        names.push(entry.trim());
      } else if (entry && typeof entry === "object" && typeof entry.name === "string" && entry.name.trim()) {
        names.push(entry.name.trim());
      }
    }
    return [...new Set(names)];
  };

  // Site name / journal
  const journalTitle = getMeta([
    'meta[name="citation_journal_title"]',
    'meta[name="citation_conference_title"]',
  ]);

  let publisherName = "";
  const ldPublisher = findJsonLdField(["publisher"]);
  if (typeof ldPublisher === "string") {
    publisherName = ldPublisher.trim();
  } else if (ldPublisher && typeof ldPublisher === "object" && typeof ldPublisher.name === "string") {
    publisherName = ldPublisher.name.trim();
  }

  const siteName =
    journalTitle ||
    getMeta([
      'meta[property="og:site_name"]',
      'meta[name="application-name"]',
      'meta[name="DC.publisher"]',
      'meta[name="dc.publisher"]',
    ]) ||
    publisherName ||
    "";

  // Title
  const ldHeadline = findJsonLdField(["headline", "name"]);
  let title =
    getMeta([
      'meta[name="citation_title"]',
      'meta[name="DC.title"]',
      'meta[name="dc.title"]',
      'meta[property="og:title"]',
      'meta[name="twitter:title"]',
    ]) ||
    (typeof ldHeadline === "string" ? ldHeadline.trim() : "") ||
    document.title.trim();

  // Strip trailing " - SiteName" or " | SiteName" if it duplicates siteName
  if (siteName && title.length > siteName.length + 3) {
    const escapedSite = siteName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const suffixPattern = new RegExp(`\\s[-|–—·:]\\s${escapedSite}$`, "i");
    title = title.replace(suffixPattern, "").trim();
  }

  // Authors
  let authors = getAllMeta([
    'meta[name="citation_author"]',
    'meta[name="DC.creator"]',
    'meta[name="dc.creator"]',
  ]);
  if (authors.length === 0) {
    authors = extractJsonLdAuthors();
  }
  if (authors.length === 0) {
    authors = getAllMeta([
      'meta[name="author"]',
      'meta[property="article:author"]',
      'meta[name="byl"]',
    ]);
  }
  // Ignore URL-shaped article:author values (common Facebook profile links)
  authors = authors.filter((a) => !/^https?:\/\//i.test(a));

  // YouTube channel fallback
  if (authors.length === 0 && /youtube\.com$/i.test(location.hostname)) {
    const channelEl =
      document.querySelector('link[itemprop="name"]') ||
      document.querySelector("#owner #channel-name a");
    const channelName =
      channelEl?.getAttribute("content")?.trim() || channelEl?.textContent?.trim();
    if (channelName) authors = [channelName];
  }

  // GitHub owner fallback
  if (authors.length === 0 && /^github\.com$/i.test(location.hostname)) {
    const parts = location.pathname.split("/").filter(Boolean);
    if (parts.length >= 2) {
      authors = [parts[0]];
    }
  }

  // Publication date
  const ldDate = findJsonLdField(["datePublished", "dateCreated", "uploadDate"]);
  let date =
    getMeta([
      'meta[name="citation_publication_date"]',
      'meta[name="citation_date"]',
      'meta[name="citation_online_date"]',
      'meta[property="article:published_time"]',
      'meta[property="og:published_time"]',
      'meta[name="pubdate"]',
      'meta[name="publishdate"]',
      'meta[name="date"]',
      'meta[name="DC.date.issued"]',
      'meta[name="DC.date"]',
      'meta[name="dc.date"]',
      'meta[name="dcterms.created"]',
    ]) ||
    (typeof ldDate === "string" ? ldDate.trim() : "");

  if (!date) {
    const timeEl =
      document.querySelector("article time[datetime]") ||
      document.querySelector("main time[datetime]") ||
      document.querySelector("time[datetime]");
    if (timeEl) {
      date = timeEl.getAttribute("datetime")?.trim() || "";
    }
  }

  // DOI & arXiv
  let doi = getMeta([
    'meta[name="citation_doi"]',
    'meta[name="DC.identifier.doi"]',
    'meta[name="dc.identifier.doi"]',
  ]);
  if (!doi) {
    const dcId = getMeta(['meta[name="DC.identifier"]', 'meta[name="dc.identifier"]']);
    const doiMatch = dcId.match(/10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/);
    if (doiMatch) doi = doiMatch[0];
  }
  doi = doi.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "");

  let arxiv = getMeta(['meta[name="citation_arxiv_id"]']);
  if (!arxiv && /arxiv\.org$/i.test(location.hostname)) {
    const arxivMatch = location.pathname.match(/^\/(?:abs|pdf|html)\/(\d{4}\.\d{4,5}(?:v\d+)?)/i);
    if (arxivMatch) arxiv = arxivMatch[1];
  }

  // Infer Hayagriva entry type & parent type
  const ogType = getMeta(['meta[property="og:type"]']).toLowerCase();
  let type = "web";
  let parentType = siteName ? "web" : "none";

  if (journalTitle || doi || arxiv) {
    type = "article";
    parentType = journalTitle ? "periodical" : "web";
  } else if (/youtube\.com$|youtu\.be$/i.test(location.hostname) || ogType.startsWith("video")) {
    type = "video";
    parentType = siteName ? "web" : "none";
  } else if (ogType === "article") {
    type = "article";
    parentType = siteName ? "blog" : "none";
  }

  const canonicalUrl =
    document.querySelector('link[rel="canonical"]')?.getAttribute("href")?.trim() || "";

  return {
    title,
    authors,
    date,
    url: location.href,
    canonicalUrl,
    siteName,
    type,
    parentType,
    doi,
    arxiv,
  };
}
