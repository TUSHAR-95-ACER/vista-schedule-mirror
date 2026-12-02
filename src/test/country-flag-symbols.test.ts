import { describe, expect, it } from 'vitest';
import { addCountryFlagSymbols } from '@/components/shared/RichTextEditor';

describe('journal country flag symbols', () => {
  it('shows the EU, UK, and US flags before standalone region codes', () => {
    expect(addCountryFlagSymbols('<p>GB GBPUSD, EU EURUSD, US market</p>')).toBe(
      '<p>🇬🇧 GB GBPUSD, 🇪🇺 EU EURUSD, 🇺🇸 US market</p>',
    );
  });

  it('does not alter instrument names or add duplicate flags', () => {
    expect(addCountryFlagSymbols('<p>EURUSD GBPUSD USDJPY 🇪🇺 EU 🇬🇧 GB</p>')).toBe(
      '<p>EURUSD GBPUSD USDJPY 🇪🇺 EU 🇬🇧 GB</p>',
    );
  });
});