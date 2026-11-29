import { describe, expect, it } from 'vitest';
import {
  MANUAL_IDLE_MS,
  PROFILE_SETTINGS,
  SETTINGS_PAGES,
  SETTING_HELP,
  contrastRatio,
  createMenuStack,
  defaultProfile,
  menuAudible,
  createMenu,
  pagedSettingIds,
  settingsPage,
  type MenuLit,
} from '../src';
import { createGamepadPoller } from '../src/adapters/web/input';
import { createInput } from '../src/input';
import { DEFAULT_LOOK, resolveLook } from '../src/adapters/web/ui';

// The in-game menus: every setting on a page, direct choosing (arrows, a pointer, a stick) beside the
// one-switch scan, and the colours of the menus at the contrast the accessibility rules ask for.

describe('settings pages', () => {
  it('every player setting is on exactly one page', () => {
    const ids = pagedSettingIds();
    expect([...ids].sort()).toEqual(PROFILE_SETTINGS.map((s) => s.id).sort());
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every page can be said in full with one switch, at every value, and every setting has a help line', () => {
    const profile = defaultProfile();
    for (const p of SETTINGS_PAGES) {
      const page = settingsPage(p.id, { profile: () => profile });
      if (page.entries.length === 0) continue;
      expect(menuAudible(createMenu({ title: page.title, entries: page.entries, dwellMs: profile.dwellMs }), profile.dwellMs).pass, p.id).toBe(true);
    }
    for (const s of PROFILE_SETTINGS) expect(SETTING_HELP[`profile:${s.id}`], s.id).toBeTruthy();
  });

  it('the accessibility page offers the first-run ways to play again', () => {
    const page = settingsPage('accessibility', { profile: () => defaultProfile() });
    expect(page.entries.map((e) => e.id)).toEqual(expect.arrayContaining(['setup:just-play', 'setup:sound', 'setup:sight', 'setup:time', 'profile:simple']));
  });
});

describe('direct choosing beside the scan', () => {
  const stack = () => {
    const said: MenuLit[] = [];
    let scanning = true;
    const menus = createMenuStack({ dwellMs: () => 1500, scanning: () => scanning, say: (lit) => void said.push(lit) });
    return { menus, said, off: () => (scanning = false) };
  };
  const entries = [
    { kind: 'action' as const, id: 'a', label: 'A' },
    { kind: 'setting' as const, id: 's', name: 'Speed', choices: [{ label: 'Slow' }, { label: 'Fast' }, { label: 'Faster' }], current: () => 0 },
    { kind: 'action' as const, id: 'b', label: 'B' },
  ];

  it('move lights the next row and says it; the scan then waits, and carries on after a quiet spell', () => {
    const { menus, said } = stack();
    menus.open({ title: 'M', entries }, 0);
    menus.move(10, 1);
    expect(said.at(-1)!.id).toBe('s');
    menus.tick(5000);
    expect(said.at(-1)!.id).toBe('s'); // not moved on by itself while the player is choosing
    menus.tick(10 + MANUAL_IDLE_MS + 1);
    menus.tick(10 + MANUAL_IDLE_MS + 20000);
    expect(said.at(-1)!.id).not.toBe('s');
  });

  it('adjust changes a setting both ways, wrapping round', () => {
    const { menus } = stack();
    menus.open({ title: 'M', entries }, 0);
    menus.select(1, 1);
    expect(menus.adjust(2, -1)).toMatchObject({ kind: 'changed', id: 's', choice: 2 });
    expect(menus.adjust(3, 1)).toMatchObject({ kind: 'changed', id: 's', choice: 1 });
    menus.select(4, 0);
    expect(menus.adjust(5, 1)).toBeNull(); // an action has no value
  });

  it('with scanning off the highlight never moves by itself', () => {
    const { menus, said, off } = stack();
    off();
    menus.open({ title: 'M', entries }, 0);
    for (let t = 0; t < 60000; t += 500) menus.tick(t);
    expect(said).toHaveLength(1);
  });
});

describe('the gamepad in a menu', () => {
  it('the d-pad moves a menu when the game takes it, and is the switch when it does not', () => {
    const machine = createInput();
    const pad = { index: 0, buttons: Array.from({ length: 16 }, () => ({ pressed: false })), axes: [0, 0] };
    const navs: string[] = [];
    let presses = 0;
    let taking = true;
    const poller = createGamepadPoller(() => [pad], machine, { onPress: () => void presses++, onEscape: () => undefined, onNav: (d) => (navs.push(d), taking) });
    const tap = (b: number): void => {
      pad.buttons[b]!.pressed = true;
      poller.poll();
      pad.buttons[b]!.pressed = false;
      poller.poll();
    };
    tap(13);
    expect(navs).toEqual(['down']);
    expect(presses).toBe(0);
    taking = false;
    tap(13);
    expect(presses).toBe(1);
    pad.axes = [0, -0.9];
    taking = true;
    poller.poll();
    poller.poll();
    expect(navs.filter((d) => d === 'up')).toHaveLength(1); // one move for one push
  });
});

describe('menu colours', () => {
  it('text is at least 4.5 to 1 and lines at least 3 to 1 on the panel, in every look', () => {
    const base = defaultProfile();
    for (const profile of [base, { ...base, theme: 'high-contrast' as const }, { ...base, palette: 'colourblind' as const }]) {
      const look = resolveLook(DEFAULT_LOOK, profile);
      for (const text of [look.ink, look.dim, look.accent]) expect(contrastRatio(text, look.mid)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(look.line, look.mid)).toBeGreaterThanOrEqual(3);
    }
  });
});
