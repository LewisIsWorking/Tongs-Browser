import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DRAFT_KEY } from '../../src/loadtimes/LoadRecorder.js';
import { loadingPage } from './support/loadingPage.js';

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('a load that never finished', () => {
  it('is handed in by the next one, with where it had got to', () => {
    const first = loadingPage();
    first.at(10_000, 'init');
    first.at(500_000);
    first.leave();

    const second = loadingPage();
    second.at(5000, 'init');
    second.at(20_000, 'ready');
    second.settle();
    const loads = second.handedIn();
    expect(loads.map(({ finished, seconds }) => [finished, seconds])).toEqual([
      [false, 500],
      [true, 20],
    ]);
    expect(loads[0]?.stages.at(-1)?.stage).toBe('prepare');
  });

  it('is not replaced by a quick refresh straight after it', () => {
    const slow = loadingPage();
    slow.at(500_000);
    slow.leave();
    const quick = loadingPage();
    quick.at(4000);
    quick.leave();
    const third = loadingPage();
    third.at(5000, 'init');
    third.at(20_000, 'ready');
    third.settle();
    expect(third.handedIn()[0]).toMatchObject({ finished: false, seconds: 500 });
  });

  it('is not worth keeping when it was short, or another world', () => {
    const short = loadingPage();
    short.at(8000);
    short.leave();
    const next = loadingPage();
    next.wholeLoad();
    expect(next.handedIn()).toHaveLength(1);

    const other = { at: '2026-12-26T10:00:00Z', world: 'c05', seconds: 400, stages: [] };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(other));
    const after = loadingPage();
    after.wholeLoad();
    expect(after.handedIn()).toHaveLength(1);
  });

  it('is not left behind by a page closed after its world was ready', () => {
    const one = loadingPage();
    one.wholeLoad();
    one.at(900_000);
    one.leave();
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });
});

describe('what must never stop Foundry opening', () => {
  it('goes without a draft when the browser refuses storage', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('refused');
    });
    const one = loadingPage();
    one.wholeLoad();
    expect(one.handedIn()).toHaveLength(1);
  });

  it('goes without a draft when storage is full, broken or refuses to forget', () => {
    localStorage.setItem(DRAFT_KEY, '{not json');
    const full = (): never => {
      throw new Error('full');
    };
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(full);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(full);
    const one = loadingPage();
    one.wholeLoad();
    expect(one.handedIn()).toHaveLength(1);
  });

  it('loses only the record when Foundry refuses it or has no user', async () => {
    const setFlag = vi.fn(() => Promise.reject(new Error('no')));
    loadingPage({ game: { user: { setFlag } } }).wholeLoad();
    loadingPage({ game: undefined }).wholeLoad();
    await Promise.resolve();
    expect(setFlag).toHaveBeenCalledOnce();
  });

  it('works in a browser that lists no files', () => {
    const one = loadingPage({ performance: { now: () => 1000 } });
    one.wholeLoad();
    expect(one.handedIn()[0]?.stages[0]?.files).toBe(0);
  });

  it("does not time COO's helper GM, nor run without a page", () => {
    expect(loadingPage({ navigator: { webdriver: true } }).recorder).toBeNull();
    expect(loadingPage({ document: undefined }).recorder).toBeNull();
    const bare = document.implementation.createHTMLDocument();
    expect(loadingPage({ document: bare }).recorder).not.toBeNull();
  });
});
