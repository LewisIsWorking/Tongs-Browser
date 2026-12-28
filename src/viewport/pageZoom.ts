/**
 * How far the browser has zoomed this page, measured from the pointer. Added 2026-12-26.
 *
 * `innerWidth` is in the page's own pixels, which shrink with browser zoom; `outerWidth` is in the
 * screen's, which do not. The two can only be compared once the zoom is known, and no browser says what
 * it is: `devicePixelRatio` mixes it with the computer's own display scale.
 *
 * ⭐ A POINTER EVENT CARRIES BOTH. It gives its place on the screen and its place on the page, so how far
 *    the pointer moved on each is the zoom: 180 screen pixels over 200 page pixels is 90%.
 * ⚠️ ONE CROSSING IS NOT ENOUGH (2026-12-27). If the page moves on the screen between two readings (a browser
 *    panel opens, the window is dragged), that shift is counted as pointer travel: 300 px of it over a 550 px
 *    crossing reads as 155%. So several crossings in a row must agree, and one that does not starts again.
 * ⚠️ Unknown until the pointer has crossed enough of the page, and again after every zoom change
 *    (`devicePixelRatio` changes with it), so callers must treat null as "leave everything alone".
 */

/** The parts of a pointer event the zoom is read from. */
export interface PointerPlace {
  readonly screenX: number;
  readonly clientX: number;
  /** False for an event a script made, whose screen place is only a guess (Tongs' own pointer does this). */
  readonly isTrusted?: boolean;
}

/** The pointer must cross this many page pixels, so that whole-pixel rounding stays under one percent. */
const MIN_TRAVEL_PX = 200;

/** This many crossings in a row must agree before the zoom is believed. */
const AGREEING_CROSSINGS = 3;

/** How far apart two crossings may be and still agree: whole-pixel rounding alone can reach two percent. */
const AGREEMENT = 0.03;

export class PageZoom {
  private last: PointerPlace | null = null;
  private ratio: number | null = null;
  private crossings = 0;
  private onScreen = 0;
  private onPage = 0;

  /** Takes one pointer position, seen while the page had this `devicePixelRatio`. */
  see(place: PointerPlace, devicePixelRatio: number): void {
    this.forgetIfRescaled(devicePixelRatio);
    if (place.isTrusted === false) {
      return;
    }
    if (this.last === null) {
      this.last = { screenX: place.screenX, clientX: place.clientX };
      return;
    }
    const onPage = place.clientX - this.last.clientX;
    if (Math.abs(onPage) < MIN_TRAVEL_PX) {
      return;
    }
    const measured = (place.screenX - this.last.screenX) / onPage;
    this.last = { screenX: place.screenX, clientX: place.clientX };
    if (!Number.isFinite(measured) || measured <= 0 || !this.agrees(measured)) {
      this.startAgain();
      return;
    }
    this.crossings += 1;
    this.onPage += Math.abs(onPage);
    this.onScreen += measured * Math.abs(onPage);
  }

  /** The zoom (1 is 100%), or null while it is not known for this `devicePixelRatio`. */
  read(devicePixelRatio: number): number | null {
    this.forgetIfRescaled(devicePixelRatio);
    return this.crossings < AGREEING_CROSSINGS ? null : this.onScreen / this.onPage;
  }

  private agrees(measured: number): boolean {
    const soFar = this.crossings === 0 ? measured : this.onScreen / this.onPage;
    return Math.abs(measured / soFar - 1) <= AGREEMENT;
  }

  private startAgain(): void {
    this.crossings = 0;
    this.onScreen = 0;
    this.onPage = 0;
  }

  private forgetIfRescaled(devicePixelRatio: number): void {
    if (this.ratio !== devicePixelRatio) {
      this.ratio = devicePixelRatio;
      this.last = null;
      this.startAgain();
    }
  }
}
