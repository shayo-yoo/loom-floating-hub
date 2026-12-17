import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import extension, { normalizeState, fingerprint, isSmallLauncher } from './index.js';

test('manifest matches standalone lifecycle module', async () => {
    const manifest = JSON.parse(await readFile(new URL('./manifest.json', import.meta.url)));
    assert.equal(manifest.id, 'floating-hub-portable'); assert.equal(manifest.entry, 'index.js');
    assert.equal(manifest.version, '0.3.0');
    assert.deepEqual(manifest.permissions, []); assert.deepEqual(manifest.dependencies, []);
    assert.equal(typeof extension.activate, 'function'); assert.equal(typeof extension.deactivate, 'function');
});

test('normalization migrates old side and height preferences into the dock and bounds position', () => {
    assert.equal(normalizeState(null).mode, 'both');
    const state=normalizeState({ mode:'bad', side:'bad', y:4, items:[null, {}, {kind:'id',value:'a'}, {kind:'id',value:'a'}, {kind:'script',value:'s',title:'A'}, {kind:'script',value:'s',title:'B'}], released:[1, 'launcher:x', 'launcher:x'] });
    assert.deepEqual(state.dock,{side:'right',y:1}); assert.equal(state.version,2); assert.equal(state.items.length,3);
    assert.deepEqual(state.released,['launcher:x']); assert.doesNotThrow(()=>structuredClone(state));
    assert.deepEqual(normalizeState({version:1,side:'left',y:0.2}).dock,{side:'left',y:0.2});
    assert.deepEqual(normalizeState({version:2,dock:{side:'left',y:-2},side:'right',y:0.8}).dock,{side:'left',y:0});
});

test('explicit launcher identity takes priority and survives renamed labels', () => {
    const element={ id:'changing-id', getAttribute(name) { return {'data-loom-launcher':'world-book-manager',title:'世界书'}[name] || null; } };
    assert.deepEqual(fingerprint(element),{kind:'launcher',value:'world-book-manager',title:'世界书'});
});

test('manual eligibility rejects page roots and large controls before capture', () => {
    assert.equal(isSmallLauncher(null, {}),false);
    const element={ nodeType:1, isContentEditable:false, matches(s) { return s.startsWith('html') ? false : true; }, querySelector() { return null; }, getBoundingClientRect() { return {width:900,height:600}; } };
    assert.equal(isSmallLauncher(element, {getComputedStyle(){throw new Error('large node must be rejected first');}}),false);
});
