import { readFileSync, readdirSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { chargesText, harmDie, harmPool, isHarmEntry } from '../../src/harm/harmPool.js';
import { diceToGiveUp, usePower } from '../../src/harm/harmPowers.js';
import { NIGHTMARE_EFFECTS } from '../../src/harm/harmRules.js';
import { chat, makeWarden } from './support/harmWorld.js';

/** Void Embers: which slots they are, what spends them, and the cards. Written 2026-12-27. */
describe('which slots are Void Embers', () => {
  it('reads the rank 7 slots of a spontaneous entry whose only spell is Harm', () => {
    const { actor, entry } = makeWarden();
    expect(harmPool(actor)).toEqual({ entry, rank: 7, value: 6, max: 7, dc: 31 });
  });

  it('knows Harm by its name when it has no slug, and lets a cantrip share the entry', () => {
    const { actor, items, spell } = makeWarden();
    items.pop();
    items.push(spell(null), spell('shield', ['cantrip'], 'Shield'));
    expect(harmPool(actor)?.value).toBe(6);
  });

  it('is none for a prepared font, an entry with another spell, an empty one, or a copy at 0 of 0', () => {
    const prepared = makeWarden();
    prepared.entry.system.prepared.value = 'prepared';
    const mixed = makeWarden();
    mixed.items.push(mixed.spell('heal', [], 'Heal'));
    const empty = makeWarden();
    empty.items.pop();
    for (const { actor } of [prepared, mixed, empty, makeWarden({ value: 0, max: 0 })]) {
      expect(harmPool(actor)).toBeNull();
    }
    expect(harmPool(null)).toBeNull();
    expect(harmPool({})).toBeNull();
    expect(isHarmEntry({ type: 'spellcastingEntry' })).toBe(false);
    expect(
      isHarmEntry({ type: 'spellcastingEntry', system: { prepared: { value: 'spontaneous' } } })
    ).toBe(false);
  });

  it('reads a missing value as none left and a missing DC as unknown', () => {
    const { actor, entry, slot } = makeWarden();
    (slot as { value?: number }).value = undefined as never;
    entry.statistic = null;
    expect(harmPool(actor)).toMatchObject({ value: 0, dc: null });
  });

  it('rolls d8s, or d10s with Harming Hands', () => {
    const { actor, items } = makeWarden();
    expect(harmDie(actor)).toBe('d8');
    items.push({ type: 'feat', slug: 'harming-hands' });
    expect(harmDie(actor)).toBe('d10');
    expect(harmDie(null)).toBe('d8');
  });

  it('says one charge and several', () => {
    expect([chargesText(1), chargesText(0), chargesText(6)]).toEqual([
      '1 Void Ember',
      '0 Void Embers',
      '6 Void Embers',
    ]);
  });
});

describe('spending and gaining', () => {
  it('Blood Shackle gives up 4 of 7 dice for 2d10 persistent bleed, and says why the charge went', async () => {
    const { actor, entry } = makeWarden();
    const ChatMessage = chat();
    expect(await usePower(actor, { kind: 'shackle', dice: 4 }, { ChatMessage })).toBeNull();
    expect(entry.update).toHaveBeenCalledWith(
      { 'system.slots.slot7.value': 5 },
      { 'tongs-browser': { reason: 'Blood Shackle' } }
    );
    const { content } = ChatMessage.create.mock.calls[0]![0];
    expect(content).toContain('@Damage[(3d8)[void],(2d10)[persistent,bleed]]');
    expect(content).toContain('@Check[fortitude|dc:31|basic]');
  });

  it('gives the wiki’s own example: 8d10 becomes 4d10 void and 2d10 bleed', async () => {
    const { actor, items } = makeWarden({ rank: 8 });
    items.push({ type: 'feat', slug: 'harming-hands' });
    const ChatMessage = chat();
    await usePower(actor, { kind: 'shackle', dice: 4 }, { ChatMessage });
    expect(ChatMessage.create.mock.calls[0]![0].content).toContain(
      '(4d10)[void],(2d10)[persistent,bleed]'
    );
  });

  it('gives up every die for bleed alone, as the wiki does against a vampire', async () => {
    const { actor } = makeWarden({ rank: 8 });
    const ChatMessage = chat();
    await usePower(actor, { kind: 'shackle', dice: 8 }, { ChatMessage });
    const { content } = ChatMessage.create.mock.calls[0]![0];
    expect(content).toContain('@Damage[(4d10)[persistent,bleed]]');
    expect(content).toContain('Blood Tether');
    expect(content).toContain('escape my hunger in this life');
  });

  it('offers dice in twos', () => {
    expect([1, 2, 3, 7, 8].map(diceToGiveUp)).toEqual([[], [2], [2], [2, 4, 6], [2, 4, 6, 8]]);
  });

  it('Void Nightmare spends 1, asks a Will save and links the three durations', async () => {
    const { actor, slot } = makeWarden();
    const ChatMessage = { implementation: chat() };
    await usePower(actor, { kind: 'nightmare', nameKnown: true }, { ChatMessage });
    expect(slot.value).toBe(5);
    const { content } = ChatMessage.implementation.create.mock.calls[0]![0];
    expect(content).toContain('@Check[will|dc:31|traits:');
    expect(content).toContain('one worse than the roll');
    for (const { id } of Object.values(NIGHTMARE_EFFECTS)) {
      expect(content).toContain(`@UUID[Compendium.tongs-browser.tongs-effects.Item.${id}]`);
    }
  });

  it('leaves the name rule and an unknown DC out, and binds the undead with a Will save', async () => {
    const { actor, entry } = makeWarden();
    entry.statistic = null;
    const ChatMessage = { create: chat().create };
    await usePower(actor, { kind: 'nightmare', nameKnown: false }, { ChatMessage });
    await usePower(actor, { kind: 'bind' }, { ChatMessage });
    const [nightmare, bind] = ChatMessage.create.mock.calls.map(([data]) => data.content);
    expect(nightmare).not.toContain('one worse');
    expect(bind).toContain('@Check[will]');
    expect(bind).toContain('your transfer to me');
    expect(nightmare).toContain('The cell is the same');
    expect(nightmare).toContain('-2 status penalty');
    expect(nightmare).toContain('imprecise sense of the caster within 1,000 ft (300 m)');
    expect(ChatMessage.create.mock.calls[0]![0]).toMatchObject({ speaker: { alias: 'Selenor' } });
  });

  it('spends or gains one for any other reason with no card, and keeps a blank reason out', async () => {
    const { actor, entry, slot } = makeWarden();
    const ChatMessage = chat();
    await usePower(actor, { kind: 'spend', reason: '  ' }, { ChatMessage });
    expect(entry.update).toHaveBeenLastCalledWith({ 'system.slots.slot7.value': 5 }, {});
    await usePower(actor, { kind: 'gain', reason: ' a grave ' }, {});
    expect(entry.update).toHaveBeenLastCalledWith(
      { 'system.slots.slot7.value': 6 },
      { 'tongs-browser': { reason: 'a grave' } }
    );
    expect(slot.value).toBe(6);
    expect(ChatMessage.create).not.toHaveBeenCalled();
  });

  it('refuses at none, at full, and once the entry is gone, changing nothing', async () => {
    const empty = makeWarden({ value: 0 });
    expect(await usePower(empty.actor, { kind: 'bind' }, {})).toContain('none to spend');
    const full = makeWarden({ value: 7 });
    expect(await usePower(full.actor, { kind: 'gain', reason: '' }, {})).toContain('no room');
    expect(await usePower({ items: [] }, { kind: 'bind' }, {})).toContain('no Void Embers');
    expect(empty.entry.update).not.toHaveBeenCalled();
    expect(full.entry.update).not.toHaveBeenCalled();
  });
});

describe('the Tongs Effects compendium', () => {
  it('ships each duration the card links, in a pack module.json shows to players', () => {
    const files = readdirSync('packs-src/tongs-effects').map(
      (file) =>
        JSON.parse(readFileSync(`packs-src/tongs-effects/${file}`, 'utf8')) as {
          _id: string;
          _key: string;
          name: string;
        }
    );
    for (const { id, label } of Object.values(NIGHTMARE_EFFECTS)) {
      expect(id).toMatch(/^[A-Za-z0-9]{16}$/);
      expect(files).toContainEqual(
        expect.objectContaining({
          _id: id,
          _key: `!items!${id}`,
          name: `Effect: Void Nightmare (${label})`,
        })
      );
    }
    const { packs } = JSON.parse(readFileSync('module.json', 'utf8')) as { packs: object[] };
    expect(packs).toContainEqual(
      expect.objectContaining({
        path: 'packs/tongs-effects',
        type: 'Item',
        ownership: { PLAYER: 'OBSERVER', ASSISTANT: 'OWNER' },
      })
    );
  });
});
