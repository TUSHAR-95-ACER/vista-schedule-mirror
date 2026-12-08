import { describe, expect, it } from 'vitest';
import { extractArticlePreviewMetadata } from '../../supabase/functions/_shared/article-preview-metadata';

describe('article preview metadata extraction', () => {
  it('extracts available headline, summary, image, and date from structured news metadata', () => {
    const html = `
      <html><head>
        <script type="application/ld+json">
          {"@type":"NewsArticle","headline":"Markets Rise &amp; Hold","description":"A useful market summary.","image":{"url":"/images/markets.jpg"},"datePublished":"2026-12-07"}
        </script>
      </head><body></body></html>`;

    expect(extractArticlePreviewMetadata(html, 'https://news.example.com/story/markets')).toEqual({
      title: 'Markets Rise & Hold',
      description: 'A useful market summary.',
      image: 'https://news.example.com/images/markets.jpg',
      siteName: '',
      publishedAt: '2026-12-07',
    });
  });

  it('uses standard page metadata when a site does not provide structured article data', () => {
    const html = `<html><head>
      <title>Market Update &amp; Outlook</title>
      <meta content="Market Update &amp; Outlook" property="og:title">
      <meta content="Rates and equities moved today." name="description">
      <meta content="/images/market-update.png" property="og:image">
      <meta content="Example News" property="og:site_name">
    </head><body></body></html>`;

    expect(extractArticlePreviewMetadata(html, 'https://news.example.com/update')).toEqual({
      title: 'Market Update & Outlook',
      description: 'Rates and equities moved today.',
      image: 'https://news.example.com/images/market-update.png',
      siteName: 'Example News',
      publishedAt: '',
    });
  });

  it('does not present access-denied response metadata as an article preview', () => {
    const html = `<html><head>
      <title>403 Forbidden</title>
      <meta property="og:description" content="Access denied">
      <meta property="og:image" content="/errors/forbidden.png">
    </head><body><h1>Forbidden</h1></body></html>`;

    expect(extractArticlePreviewMetadata(html, 'https://news.example.com/story')).toEqual({
      title: '',
      description: '',
      image: '',
      siteName: '',
      publishedAt: '',
    });
  });
});