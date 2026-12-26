import { describe, expect, it } from 'vitest';
import { browserName, readGraphics } from '../../src/loadtimes/machine.js';

describe('the machine', () => {
  it('names the browser itself, not its engine or the decoy', () => {
    const brands = [
      { brand: 'Not)A;Brand', version: '8' },
      { brand: 'Chromium', version: '143' },
      { brand: 'Microsoft Edge', version: '143' },
    ];
    expect(browserName({ userAgentData: { platform: 'Windows', brands } })).toBe(
      'Microsoft Edge 143 on Windows'
    );
    expect(browserName({ userAgentData: { brands } })).toBe('Microsoft Edge 143');
  });

  it('falls back to the user agent, and to nothing', () => {
    expect(browserName({ userAgent: 'Mozilla/5.0 (X11) Gecko/20100101 Firefox/146.0' })).toBe(
      'Firefox 146'
    );
    expect(browserName({ userAgent: 'AppleWebKit/605 Version/26.1 Safari/605' })).toBe('Safari 26');
    expect(browserName({ userAgent: 'something else' })).toBe('');
    expect(browserName(undefined)).toBe('');
  });

  const context = (
    name: unknown,
    extension: object | null = {}
  ): Parameters<typeof readGraphics>[0] => ({
    getExtension: () => extension,
    getParameter: (id) => (id === 0x9246 ? name : 'WebKit WebGL'),
  });

  it('reads the graphics card out of the name WebGL gives it', () => {
    const windows = 'ANGLE (AMD, AMD Radeon RX 9070 (0x00007550) Direct3D11 vs_5_0 ps_5_0, D3D11)';
    expect(readGraphics(context(windows))).toEqual({
      graphics: 'AMD Radeon RX 9070',
      software: false,
    });
    expect(readGraphics(context(windows, null)).graphics).toBe('WebKit WebGL');
    expect(readGraphics(context('Radeon RX 9070, or similar')).graphics).toBe(
      'Radeon RX 9070, or similar'
    );
  });

  it('knows a processor drawing in place of a graphics card', () => {
    const google =
      'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)';
    expect(readGraphics(context(google)).software).toBe(true);
    const basic =
      'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)';
    expect(readGraphics(context(basic))).toEqual({
      graphics: 'Microsoft Basic Render Driver',
      software: true,
    });
  });

  it('claims nothing when there is no map to ask', () => {
    expect(readGraphics(undefined)).toEqual({ graphics: '', software: false });
    expect(readGraphics(context(null)).graphics).toBe('');
  });
});
