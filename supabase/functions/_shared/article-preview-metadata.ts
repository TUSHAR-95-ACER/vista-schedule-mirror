export interface ArticlePreviewMetadata {
  title: string;
  description: string;
  image: string;
  siteName: string;
  publishedAt: string;
}

type JsonRecord = Record<string, unknown>;

function decodeHtml(value: string): string {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (entity, code: string) => {
    const normalized = code.toLowerCase();
    if (normalized.startsWith('#x')) {
      const point = Number.parseInt(normalized.slice(2), 16);
      return Number.isFinite(point) ? String.fromCodePoint(point) : entity;
    }
    if (normalized.startsWith('#')) {
      const point = Number.parseInt(normalized.slice(1), 10);
      return Number.isFinite(point) ? String.fromCodePoint(point) : entity;
    }
    const named: Record<string, string> = {
      amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
    };
    return named[normalized] ?? entity;
  });
}

function cleanText(value: string): string {
  return decodeHtml(value.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getAttribute(tag: string, name: string): string {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = tag.match(new RegExp(`(?:^|\\s)${escapedName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return cleanText(match?.[1] ?? match?.[2] ?? match?.[3] ?? '');
}

function getMeta(html: string, names: string[]): string {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0];
    const key = (getAttribute(tag, 'property') || getAttribute(tag, 'name')).toLowerCase();
    if (names.includes(key)) {
      const content = getAttribute(tag, 'content');
      if (content) return content;
    }
  }
  return '';
}

function readJsonLd(html: string): JsonRecord[] {
  const records: JsonRecord[] = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
    } else if (isRecord(value)) {
      records.push(value);
      Object.values(value).forEach(visit);
    }
  };

  for (const match of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    const source = match[1].replace(/^\s*<!--|-->\s*$/g, '').trim();
    for (const candidate of [source, decodeHtml(source)]) {
      try {
        visit(JSON.parse(candidate));
        break;
      } catch { /* try the next encoding */ }
    }
  }
  return records;
}

function firstText(value: unknown): string {
  if (typeof value === 'string') return cleanText(value);
  if (Array.isArray(value)) {
    for (const item of value) {
      const text = firstText(item);
      if (text) return text;
    }
  }
  if (isRecord(value)) {
    return firstText(value['@value'] ?? value.name ?? value.headline ?? '');
  }
  return '';
}

function firstImage(value: unknown, baseUrl: string): string {
  if (Array.isArray(value)) {
    for (const item of value) {
      const image = firstImage(item, baseUrl);
      if (image) return image;
    }
    return '';
  }

  const raw = typeof value === 'string'
    ? value
    : isRecord(value)
      ? firstText(value.url ?? value.contentUrl ?? value.thumbnailUrl ?? '')
      : '';
  if (!raw) return '';

  try {
    const imageUrl = new URL(raw, baseUrl);
    return imageUrl.protocol === 'http:' || imageUrl.protocol === 'https:' ? imageUrl.href : '';
  } catch {
    return '';
  }
}

function isErrorPageTitle(title: string): boolean {
  return /^(?:(?:\d{3}\s*)?(?:forbidden|access denied|not found|page not found|bad gateway|service unavailable|request blocked)|link not found)\b/i.test(title.trim());
}

export function extractArticlePreviewMetadata(html: string, pageUrl: string): ArticlePreviewMetadata {
  const jsonLdRecords = readJsonLd(html);
  const articleRecords = jsonLdRecords.filter(record => {
    const types = Array.isArray(record['@type']) ? record['@type'] : [record['@type']];
    return types.some(type => typeof type === 'string' && /article|news/i.test(type));
  });
  const records = articleRecords.length > 0 ? articleRecords : jsonLdRecords;

  let structuredTitle = '';
  let structuredDescription = '';
  let structuredImage = '';
  let structuredPublishedAt = '';
  for (const record of records) {
    structuredTitle ||= firstText(record.headline ?? record.name);
    structuredDescription ||= firstText(record.description);
    structuredImage ||= firstImage(record.image ?? record.thumbnailUrl, pageUrl);
    structuredPublishedAt ||= firstText(record.datePublished ?? record.dateCreated);
  }

  const titleTag = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '';
  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '';
  let title = getMeta(html, ['og:title', 'twitter:title'])
    || structuredTitle
    || cleanText(titleTag)
    || cleanText(heading);

  let description = getMeta(html, ['og:description', 'twitter:description', 'description'])
    || structuredDescription;
  let image = getMeta(html, ['og:image', 'og:image:url', 'twitter:image', 'twitter:image:src'])
    || structuredImage;

  if (!image) {
    for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
      if (getAttribute(match[0], 'rel').toLowerCase().split(/\s+/).includes('image_src')) {
        image = getAttribute(match[0], 'href');
        break;
      }
    }
  }

  if (isErrorPageTitle(title)) {
    title = '';
    description = '';
    image = '';
  }

  const rawImage = image;
  if (rawImage) {
    try {
      const imageUrl = new URL(rawImage, pageUrl);
      image = imageUrl.protocol === 'http:' || imageUrl.protocol === 'https:' ? imageUrl.href : '';
    } catch {
      image = '';
    }
  }

  let publishedAt = getMeta(html, ['article:published_time', 'date', 'pubdate', 'publish-date'])
    || structuredPublishedAt;
  if (!publishedAt) publishedAt = html.match(/<time\b[^>]*datetime\s*=\s*["']([^"']+)["']/i)?.[1] ?? '';

  return {
    title: cleanText(title),
    description: cleanText(description),
    image,
    siteName: getMeta(html, ['og:site_name']),
    publishedAt: cleanText(publishedAt),
  };
}