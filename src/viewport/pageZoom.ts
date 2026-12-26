/**
 * How far the browser has zoomed this page, measured from the pointer. Added 2026-12-26.
 *
 * `innerWidth` is in the page's own pixels, which shrink with browser zoom; `outerWidth` is in the
 * screen's, which do not. The two can only be compared once the zoom is known, and no browser says what
 * it is: `devicePixelRatio` mixes it with the computer's own display scale.
 *
 * ⭐ A POINTER EVENT CARRIES BOTH. It gives its place on the screen and its place on the page, so how far
 *    the pointer moved on each is the zoom: 180 screen pixels over 200 page pixels is 90%.
 * ⚠️ Unknown until the pointer has crossed enough of the page, and again after every zoom change
 *    (`devicePixelRatio` changes with it), so callers must treat null as "leave everything alone".
 */

/** The parts of a pointer event the zoom is read from. */
export interface PointerPlace {
  readonly screenX: number;
  readonly clientX: number;
}

/** The pointer must cross this many page pixels, so that whole-pixel rounding stays under one percent. */
const MIN_TRAVEL_PX = 200;

export class PageZoom {
  private start: PointerPlace | null = null;
  private ratio: number | null = null;
  private zoom: number | null = null;

  /** Takes one pointer position, seen while the page had this `devicePixelRatio`. */
  see(place: PointerPlace, devicePixelRatio: number): void {
    this.forgetIfRescaled(devicePixelRatio);
    if (this.start === null) {
      this.start = { screenX: place.screenX, clientX: place.clientX };
      return;
    }
    const onPage = place.clientX - this.start.clientX;
    if (Math.abs(onPage) < MIN_TRAVEL_PX) {
      return;
    }
    const measured = (place.screenX - this.start.screenX) / onPage;
    this.start = { screenX: place.screenX, clientX: place.clientX };
    /* A window moved between two readings can make nonsense; the next crossing measures it afresh. */
    this.zoom = Number.isFinite(measured) && measured > 0 ? measured : null;
  }

  /** The zoom (1 is 100%), or null while it is not known for this `devicePixelRatio`. */
  read(devicePixelRatio: number): number | null {
    this.forgetIfRescaled(devicePixelRatio);
    return this.zoom;
  }

  private forgetIfRescaled(devicePixelRatio: number): void {
    if (this.ratio !== devicePixelRatio) {
      this.ratio = devicePixelRatio;
      this.start = null;
      this.zoom = null;
    }
  }
}
