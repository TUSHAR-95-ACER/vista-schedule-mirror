import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import { UnifiedMediaBox } from '@/components/shared/UnifiedMediaBox';
import { dedupeMediaValues, encodeLinkMeta } from '@/lib/mediaSlot';

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: invokeMock } },
}));

beforeEach(() => {
  invokeMock.mockReset();
  invokeMock.mockResolvedValue({ data: { success: false } });
});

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

  it('refreshes legacy placeholder headlines when the article still exposes its metadata', async () => {
    invokeMock.mockResolvedValueOnce({
      data: {
        success: true,
        url: 'https://news.example.com/markets/market-rally',
        title: 'Markets Rally After Policy Update',
        domain: 'news.example.com',
        siteName: 'News Example',
      },
    });
    const stale = encodeLinkMeta({
      url: 'https://news.example.com/markets/market-rally',
      domain: 'news.example.com',
      siteName: 'News Example',
      title: 'Article on News Example',
      type: 'article',
    });
    const onChange = vi.fn();
    const { getByText } = render(
      <UnifiedMediaBox value={stale} onChange={onChange} label="Economic Calendar / News Screenshots" allowPageScreenshot={false} showGenericTitleFallback={false} />,
    );

    await waitFor(() => expect(getByText('Markets Rally After Policy Update')).toBeInTheDocument());
    expect(invokeMock).toHaveBeenCalledWith('fetch-url-metadata', { body: { url: 'https://news.example.com/markets/market-rally' } });
    expect(onChange).toHaveBeenCalled();
  });

  it('refreshes saved news links that have no usable preview metadata', async () => {
    invokeMock.mockResolvedValueOnce({
      data: {
        success: true,
        url: 'https://news.example.com/markets/market-rally',
        title: 'Markets Rally After Policy Update',
        description: 'Stocks advanced after the latest policy announcement.',
        image: 'https://news.example.com/images/market-rally.jpg',
        domain: 'news.example.com',
        siteName: 'News Example',
      },
    });
    const noPreview = encodeLinkMeta({
      url: 'https://news.example.com/markets/market-rally',
      domain: 'news.example.com',
      siteName: 'News Example',
      type: 'article',
      metadataChecked: true,
    });
    const onChange = vi.fn();
    const { container, getByText } = render(
      <UnifiedMediaBox value={noPreview} onChange={onChange} label="Economic Calendar / News Screenshots" allowPageScreenshot={false} showGenericTitleFallback={false} />,
    );

    await waitFor(() => expect(getByText('Markets Rally After Policy Update')).toBeInTheDocument());
    expect(container.querySelector('img[src="https://news.example.com/images/market-rally.jpg"]')).not.toBeNull();
    expect(invokeMock).toHaveBeenCalledWith('fetch-url-metadata', { body: { url: 'https://news.example.com/markets/market-rally' } });
    expect(onChange).toHaveBeenCalled();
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