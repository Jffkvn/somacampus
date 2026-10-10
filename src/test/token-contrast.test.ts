import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Parses CSS custom properties from tokens.css
 */
function parseTokensCss(): Record<string, string> {
  const tokensPath = path.resolve(__dirname, '../styles/tokens.css');
  const css = fs.readFileSync(tokensPath, 'utf-8');
  const tokens: Record<string, string> = {};

  const regex = /--([a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(css)) !== null) {
    tokens[`--${match[1].trim()}`] = match[2].trim();
  }
  return tokens;
}

function hexToRgb(hex: string): [number, number, number] {
  let clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean.split('').map((c) => c + c).join('');
  }
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function channelLuminance(val: number): number {
  const s = val / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function relativeLuminance(r: number, g: number, b: number): number {
  return (
    0.2126 * channelLuminance(r) +
    0.7152 * channelLuminance(g) +
    0.0722 * channelLuminance(b)
  );
}

function calculateContrastRatio(hex1: string, hex2: string): number {
  const [r1, g1, b1] = hexToRgb(hex1);
  const [r2, g2, b2] = hexToRgb(hex2);
  const l1 = relativeLuminance(r1, g1, b1);
  const l2 = relativeLuminance(r2, g2, b2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('R5: Production CSS Token WCAG Contrast Verification', () => {
  const tokens = parseTokensCss();

  it('successfully parses production CSS variables from tokens.css', () => {
    expect(tokens['--color-primary']).toBeDefined();
    expect(tokens['--color-accent']).toBeDefined();
    expect(tokens['--color-field-border']).toBeDefined();
    expect(tokens['--status-pending-text']).toBeDefined();
  });

  describe('Brand Core & White-label Contrast (WCAG AA >= 4.5:1)', () => {
    it('primary normal satisfies WCAG AA on white (>= 4.5:1)', () => {
      const primaryHex = tokens['--color-primary'];
      const ratio = calculateContrastRatio(primaryHex, '#FFFFFF');
      // Documented ratio: 6.30:1
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it('primary hover satisfies WCAG AA on white (>= 4.5:1)', () => {
      const hoverHex = tokens['--color-primary-hover'];
      const ratio = calculateContrastRatio(hoverHex, '#FFFFFF');
      // Documented ratio: 8.47:1
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it('on-primary white satisfies WCAG AA on primary background (>= 4.5:1)', () => {
      const onPrimary = tokens['--color-on-primary'] || '#FFFFFF';
      const primary = tokens['--color-primary'];
      const ratio = calculateContrastRatio(onPrimary, primary);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it('accent normal satisfies WCAG AA on white (>= 4.5:1)', () => {
      const accentHex = tokens['--color-accent'];
      const ratio = calculateContrastRatio(accentHex, '#FFFFFF');
      // Documented ratio: 4.69:1
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it('accent hover satisfies WCAG AA on white (>= 4.5:1)', () => {
      const hoverHex = tokens['--color-accent-hover'];
      const ratio = calculateContrastRatio(hoverHex, '#FFFFFF');
      // Documented ratio: 5.85:1
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it('on-accent white satisfies WCAG AA on accent background (>= 4.5:1)', () => {
      const onAccent = tokens['--color-on-accent'] || '#FFFFFF';
      const accent = tokens['--color-accent'];
      const ratio = calculateContrastRatio(onAccent, accent);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });
  });

  describe('Field Border Token (WCAG 1.4.11 Non-text Contrast >= 3.0:1)', () => {
    it('--color-field-border has >= 3:1 contrast against white background', () => {
      const fieldBorder = tokens['--color-field-border'];
      const ratio = calculateContrastRatio(fieldBorder, '#FFFFFF');
      // Field border (#6F8787) against white measures ~3.33:1
      expect(ratio).toBeGreaterThanOrEqual(3.0);
    });
  });

  describe('StatusPill Semantic Roles (Text on Tint Pairs >= 4.5:1)', () => {
    it('success text on success background satisfies WCAG AA (>= 4.5:1)', () => {
      const text = tokens['--status-success-text'];
      const bg = tokens['--status-success-bg'];
      const ratio = calculateContrastRatio(text, bg);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it('warning text on warning background satisfies WCAG AA (>= 4.5:1)', () => {
      const text = tokens['--status-warning-text'];
      const bg = tokens['--status-warning-bg'];
      const ratio = calculateContrastRatio(text, bg);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it('critical/error text on error background satisfies WCAG AA (>= 4.5:1)', () => {
      const text = tokens['--status-error-text'];
      const bg = tokens['--status-error-bg'];
      const ratio = calculateContrastRatio(text, bg);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it('neutral pending text on pending background satisfies WCAG AA (>= 4.5:1)', () => {
      const text = tokens['--status-pending-text'];
      const bg = tokens['--status-pending-bg'];
      const ratio = calculateContrastRatio(text, bg);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it('info text on info background satisfies WCAG AA (>= 4.5:1)', () => {
      const text = tokens['--status-info-text'];
      const bg = tokens['--status-info-bg'];
      const ratio = calculateContrastRatio(text, bg);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it('neutral text on neutral background satisfies WCAG AA (>= 4.5:1)', () => {
      const text = tokens['--status-neutral-text'];
      const bg = tokens['--status-neutral-bg'];
      const ratio = calculateContrastRatio(text, bg);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });
  });
});
