import { afterEach, describe, expect, it, vi } from 'vitest';

/** A page the game could be on, and whether the game may use full screen there */
async function allowedOn({ environment = 'disabled', framed = false, hostname = 'example.com', supported = true, sdk = true }) {
  vi.resetModules();
  const page: Record<string, unknown> = { location: { hostname } };
  page.self = page;
  page.top = framed ? {} : page;
  vi.stubGlobal('window', page);
  vi.stubGlobal('document', { fullscreenEnabled: supported, fullscreenElement: null });
  vi.stubGlobal('CrazyGames', sdk ? { SDK: { environment, init: async () => {} } } : undefined);
  const { fullScreenAllowed, noFullScreenOnCrazyGames } = await import('./fullScreen');
  const atOnce = fullScreenAllowed();
  await noFullScreenOnCrazyGames();
  return { atOnce, allowed: fullScreenAllowed() };
}

const never = { atOnce: false, allowed: false };
const always = { atOnce: true, allowed: true };

describe('full screen', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is never offered on CrazyGames, which forbids a button for it inside a game', async () => {
    expect((await allowedOn({ environment: 'crazygames' })).allowed).toBe(false);
    // (a frame or their address: not even before the SDK has answered)
    expect(await allowedOn({ environment: 'crazygames', framed: true })).toEqual(never);
    expect(await allowedOn({ environment: 'crazygames', hostname: 'neon.game-files.crazygames.com' })).toEqual(never);
    // (even when the SDK did not load there)
    expect(await allowedOn({ sdk: false, framed: true })).toEqual(never);
    expect(await allowedOn({ sdk: false, hostname: 'games.crazygames.com' })).toEqual(never);
  });

  it('is offered on a page of its own', async () => {
    expect(await allowedOn({})).toEqual(always);
    expect(await allowedOn({ sdk: false })).toEqual(always);
    expect(await allowedOn({ environment: 'local', hostname: 'localhost' })).toEqual(always);
  });

  it('is not offered where the browser has none (iPhones)', async () => {
    expect(await allowedOn({ supported: false })).toEqual(never);
  });
});
