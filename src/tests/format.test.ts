import { describe, expect, it } from 'vitest';
import { formatCost, formatNumber, formatTokens } from '../utils/format';

describe('usage formatting', () => {
  it('does not turn missing values into zero', () => {
    expect(formatTokens(undefined)).toBe('未上报');
    expect(formatCost(undefined)).toBe('未上报');
    expect(formatNumber(undefined)).toBe('未上报');
  });

  it('formats real compact values', () => {
    expect(formatTokens(1250000)).toBe('1.25M');
    expect(formatTokens(32000)).toBe('32K');
    expect(formatCost(1.2345)).toBe('$1.23');
    expect(formatNumber(0)).toBe('0');
  });
});
