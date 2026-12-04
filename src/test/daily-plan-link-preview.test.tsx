import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { UnifiedMediaBox } from '@/components/shared/UnifiedMediaBox';
import { dedupeMediaValues, encodeLinkMeta } from '@/lib/mediaSlot';

const failedArticle = encodeLinkMeta({
  url: 'https://news.example.com/markets/market-rally',
  domain: 'news.example.com',
  siteName: 'News Example',
  title: '403 Forbidden',
  type: 'article',
});

const opaqueArticle = encodeLinkMeta({
  url: 'https://aje.news/Yvz7Y',
  domain: 'aje.news',
  siteName: 'aje.news',
  title: '403 Forbidden',
  type: 'article',
});

describe('Daily Plan news link previews', () => {
  it('shows a clean article title without a generated webpage screenshot when disabled', () => {
    const { container, getByText, queryByText } = render(
      <UnifiedMediaBox value={failedArticle} onChange={vi.fn()} label="Economic Calendar / News Screenshots" allowPageScreenshot={false} />,
    );

    expect(getByText('Market Rally')).toBeInTheDocument();
    expect(queryByText('403 Forbidden')).not.toBeInTheDocument();
    expect(container.querySelector('img[src*="s.wordpress.com/mshots"]')).toBeNull();
    expect(queryByText('Screenshot unavailable')).not.toBeInTheDocument();
  });

  it('preserves webpage screenshot previews for other media-box uses by default', () => {
    const { container } = render(
      <UnifiedMediaBox value={failedArticle} onChange={vi.fn()} label="News" />,
    );

    expect(container.querySelector('img[src*="s.wordpress.com/mshots"]')).not.toBeNull();
  });

  it('does not invent a headline for an opaque Daily Plan news link', () => {
    const { getByText, queryByText } = render(
      <UnifiedMediaBox value={opaqueArticle} onChange={vi.fn()} label="Economic Calendar / News Screenshots" allowPageScreenshot={false} showGenericTitleFallback={false} />,
    );

    expect(getByText('AJE.NEWS')).toBeInTheDocument();
    expect(getByText('Open article')).toBeInTheDocument();
    expect(queryByText('Article on AJE.NEWS')).not.toBeInTheDocument();
    expect(queryByText('Yvz7Y')).not.toBeInTheDocument();
  });

  it('shows only one news preview for URLs that differ only by host prefix or fragment', () => {
    const original = encodeLinkMeta({
      url: 'https://www.finance.yahoo.com/news/market-rally/#top',
      title: 'Market Rally',
      type: 'article',
    });
    const duplicate = encodeLinkMeta({
      url: 'https://finance.yahoo.com/news/market-rally/#story',
      title: 'Duplicate copy',
      type: 'article',
    });

    expect(dedupeMediaValues([original, duplicate])).toEqual([original]);
  });
});