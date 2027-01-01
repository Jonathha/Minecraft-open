import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { OWInventoryModal } from '../src/components/openworld/OWInventoryModal';
import { OWPauseModal } from '../src/components/openworld/OWPauseModal';
import { OWTopHud } from '../src/components/openworld/OWTopHud';
import { INVENTORY_CATALOG, INVENTORY_CATEGORIES, matchesInventoryQuery } from '../src/components/openworld/owInventorySearch';
import { OW_PALETTE_BLOCKS, OW_TOOL_PRESETS, OWBlock, createBlockSlot } from '../src/game/openworld/blocks';
import type { OpenWorldSnapshot } from '../src/game/openworld/manager/owTypes';

const noop = () => {};
const snapshot: OpenWorldSnapshot = {
  active: true, worldId: 'test', worldName: 'Teste', seedInput: 'test', seedNumeric: '1',
  mode: 'creative', worldType: 'normal', renderDistance: 5, x: 0, y: 70, z: 0, chunkX: 0, chunkZ: 0,
  facing: 'Norte', biomeName: 'Planície', biomeId: 'plains', climate: { c: 0, e: 0, pv: 0, w: 0, t: 0, h: 0 },
  health: 20, maxHealth: 20, flying: false, inWater: false, underwater: false, sprinting: false,
  fps: 60, loadedChunks: 9, timeOfDay: 0.25, dayNumber: 1,
  hotbar: [createBlockSlot(OWBlock.DIRT, 2), ...Array.from({ length: 8 }, () => null)], selectedSlot: 0,
  miningActive: false, hurtFlash: false, savedToastAt: 0, targetBlockName: '',
};

const inventoryHtml = (snapshot: OpenWorldSnapshot) => renderToStaticMarkup(
  <OWInventoryModal snapshot={snapshot} onCloseInventory={noop} onPickItem={noop} onSelectSlot={noop} onCraft={noop} />
);

test('creative catalog retains all and only the actual selectable blocks and tools', () => {
  assert.equal(INVENTORY_CATALOG.length, OW_PALETTE_BLOCKS.length + OW_TOOL_PRESETS.length);
  assert.equal(new Set(INVENTORY_CATALOG.map(({item}) => item.id)).size, INVENTORY_CATALOG.length);
  assert.deepEqual(INVENTORY_CATALOG.filter(({item}) => item.kind === 'block').map(({item}) => item.blockId), OW_PALETTE_BLOCKS);
  for (const category of INVENTORY_CATEGORIES) assert.ok(INVENTORY_CATALOG.some((entry) => entry.category === category.id));
});

test('search handles accents, independent terms, punctuation, technical names and no match', () => {
  const search = (query: string) => INVENTORY_CATALOG.filter(({searchKeys}) => matchesInventoryQuery(query, ...searchKeys));
  assert.equal(search('tabuas BETULA')[0]?.item.blockId, OWBlock.BIRCH_PLANKS);
  assert.equal(search('diamante picareta')[0]?.item.id, 'ow_pickaxe_diamond');
  assert.equal(search('maçã')[0]?.item.id, 'ow_apple_gold');
  assert.equal(search('oak planks')[0]?.item.blockId, OWBlock.OAK_PLANKS);
  assert.equal(search('TNT')[0]?.item.blockId, OWBlock.TNT);
  assert.equal(search('sem item xyz').length, 0);
  assert.equal(search('   ').length, INVENTORY_CATALOG.length);
});

test('creative inventory has the searchable catalog, craft tab and nine existing hotbar slots', () => {
  const html = inventoryHtml(snapshot);
  assert.match(html, /aria-label="Inventário"/);
  assert.match(html, /Buscar itens/);
  assert.match(html, /Criar itens/);
  assert.match(html, /Categorias de itens/);
  assert.match(html, /aria-label="Picareta de Diamante"/);
  assert.equal((html.match(/aria-label="Slot [1-9]:/g) ?? []).length, 9);
  assert.match(html, /aria-label="Slot 1: Terra" aria-pressed="true"/);
});

test('survival inventory shows actual items and never exposes the creative palette', () => {
  const html = inventoryHtml({ ...snapshot, mode: 'survival' });
  assert.match(html, /Meus itens/);
  assert.match(html, /Terra/);
  assert.doesNotMatch(html, /Categorias de itens|Picareta de Diamante|Minérios/);
  assert.match(inventoryHtml({ ...snapshot, mode: 'survival', hotbar: Array.from({length: 9}, () => null) }), /Seu inventário está vazio/);
});

test('settings and top HUD expose actual existing world controls and mutually exclusive triggers', () => {
  const settings = renderToStaticMarkup(<OWPauseModal
    snapshot={snapshot} onTogglePause={noop} onSetMode={noop} onSetTime={noop}
    onSetRenderDistance={noop} cloudQuality="fancy" onSetCloudQuality={noop}
    effectVolume={1} onSetEffectVolume={noop} mouseSensitivity={1} onSetMouseSensitivity={noop}
    onSave={noop} onTeleportSpawn={noop} onExitToMenu={noop} />);
  for (const label of ['Configurações', 'Mundo', 'Vídeo', 'Controles', 'Áudio', 'Criativo', 'Sobrevivência', 'Salvar mundo', 'Ir ao spawn']) {
    assert.ok(settings.includes(label), label);
  }
  const hud = renderToStaticMarkup(<OWTopHud snapshot={snapshot} debugOpen={false} pauseOpen inventoryOpen={false} onToggleInventory={noop} onTogglePause={noop} />);
  assert.match(hud, /disabled="" aria-label="Inventário"/);
  assert.doesNotMatch(hud, />Salvo</);
});

import { canCraftRecipe, executeCraftRecipe, giveBlockToHotbar } from '../src/game/openworld/manager/owInventory';
import { OW_CRAFT_RECIPES, type OWSlotItem } from '../src/game/openworld/blocks';
const oakRecipe = OW_CRAFT_RECIPES.find((r) => r.id === 'oak_planks')!;
const fullHotbar = (): (OWSlotItem | null)[] => Array.from({length: 9}, () => createBlockSlot(OWBlock.DIRT));

test('pickup adds a multi-item drop across existing and empty stacks without loss', () => {
  const hotbar = fullHotbar();
  hotbar[0] = createBlockSlot(OWBlock.DIRT, 63);
  hotbar[1] = null;
  assert.equal(giveBlockToHotbar(hotbar, OWBlock.DIRT, 4), true);
  assert.equal(hotbar[0]?.count, 64);
  assert.equal(hotbar.at(1)?.count, 3);
});

test('pickup with insufficient capacity never mutates inventory', () => {
  const hotbar = fullHotbar();
  hotbar[0] = createBlockSlot(OWBlock.DIRT, 63);
  const before = structuredClone(hotbar);
  assert.equal(giveBlockToHotbar(hotbar, OWBlock.DIRT, 2), false);
  assert.deepEqual(hotbar, before);
});

test('craft refuses full inventory without spending resource, even with a partial output stack', () => {
  const hotbar = fullHotbar();
  hotbar[0] = createBlockSlot(OWBlock.OAK_LOG, 2);
  hotbar[1] = createBlockSlot(OWBlock.OAK_PLANKS, 63);
  const before = structuredClone(hotbar);
  assert.equal(canCraftRecipe(hotbar, 'survival', oakRecipe), false);
  assert.equal(executeCraftRecipe(hotbar, 'survival', oakRecipe), false);
  assert.deepEqual(hotbar, before);
});

test('craft consumes the last ingredient and fills its freed slot', () => {
  const hotbar = fullHotbar();
  hotbar[0] = createBlockSlot(OWBlock.OAK_LOG, 1);
  hotbar[1] = createBlockSlot(OWBlock.OAK_PLANKS, 63);
  assert.equal(canCraftRecipe(hotbar, 'survival', oakRecipe), true);
  assert.equal(executeCraftRecipe(hotbar, 'survival', oakRecipe), true);
  assert.equal(hotbar.at(0)?.blockId, OWBlock.OAK_PLANKS);
  assert.equal(hotbar[0]?.count, 3);
  assert.equal(hotbar[1]?.count, 64);
});

test('creative craft still requires output space, but never ingredients', () => {
  const hotbar = fullHotbar();
  assert.equal(canCraftRecipe(hotbar, 'creative', oakRecipe), false);
  hotbar[0] = null;
  assert.equal(canCraftRecipe(hotbar, 'creative', oakRecipe), true);
  assert.equal(executeCraftRecipe(hotbar, 'creative', oakRecipe), true);
  assert.equal(hotbar.at(0)?.blockId, OWBlock.OAK_PLANKS);
  assert.equal(hotbar.at(0)?.count, 4);
});
