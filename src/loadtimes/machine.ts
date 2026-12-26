/**
 * 🖥️ Which browser this is, and whether it draws with the graphics card. Added 2026-12-26.
 *
 * ⭐ A fast computer whose browser has graphics acceleration switched off draws every map on the processor, and
 *    nothing on screen says so. The name WebGL gives its renderer does.
 */
export interface BrowserFacts {
  readonly userAgent?: string;
  readonly userAgentData?: {
    readonly platform?: string;
    readonly brands?: readonly { readonly brand: string; readonly version: string }[];
  };
}

/** Names a Chromium browser lists beside its own: the engine, and one made up to keep sites honest. */
const NOT_ITS_NAME = /chromium|not.*brand/i;

/** "Microsoft Edge 143 on Windows", or as much of it as the browser tells. */
export function browserName(navigator: BrowserFacts | undefined): string {
  const data = navigator?.userAgentData;
  const own = data?.brands?.find(({ brand }) => !NOT_ITS_NAME.test(brand));
  if (own !== undefined) {
    const system = data?.platform ?? '';
    return `${own.brand} ${own.version}${system === '' ? '' : ` on ${system}`}`;
  }
  const agent = navigator?.userAgent ?? '';
  const firefox = /Firefox\/(\d+)/.exec(agent);
  if (firefox !== null) return `Firefox ${String(firefox[1])}`;
  const safari = /Version\/(\d+).*Safari\//.exec(agent);
  return safari === null ? '' : `Safari ${String(safari[1])}`;
}

export interface GraphicsContext {
  getExtension(name: string): unknown;
  getParameter(name: number): unknown;
}

/** WebGL's own numbers for the name of what draws: the plain one, and the full one behind an extension. */
const RENDERER = 0x1f01;
const UNMASKED_RENDERER = 0x9246;
const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software/i;

export interface Graphics {
  readonly graphics: string;
  readonly software: boolean;
}

/** What draws the map, from the context Foundry already has. Never makes one: a page has few to spare. */
export function readGraphics(gl: GraphicsContext | null | undefined): Graphics {
  if (!gl) return { graphics: '', software: false };
  const full = gl.getExtension('WEBGL_debug_renderer_info') !== null;
  const name = gl.getParameter(full ? UNMASKED_RENDERER : RENDERER);
  const raw = typeof name === 'string' ? name : '';
  return { graphics: shortGraphics(raw), software: SOFTWARE.test(raw) };
}

/** "ANGLE (AMD, AMD Radeon RX 9070 (0x7550) Direct3D11 vs_5_0 ps_5_0, D3D11)" to "AMD Radeon RX 9070". */
function shortGraphics(raw: string): string {
  const inner = /^ANGLE \([^,]*, (.*), [^,]*\)$/.exec(raw)?.[1] ?? raw;
  return inner
    .replace(/ \(0x[0-9a-f]+\).*$/i, '')
    .replace(/ Direct3D.*$/, '')
    .slice(0, 80);
}
