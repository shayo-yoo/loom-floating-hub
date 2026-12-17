import test from 'node:test';
import assert from 'node:assert/strict';
// Optional test-only library, installed outside the extension (see README).
const { JSDOM } = await import(process.env.LOOM_JSDOM_PATH || 'jsdom');
import { createHub, normalizeState, fingerprint } from './index.js';

function fixture(raw) {
    const dom = new JSDOM('<!doctype html><body><div id="send_form"><textarea></textarea></div><div id="origin"><span id="before"></span><button id="world" data-loom-launcher="world-book-manager" title="世界书" style="position:fixed;right:12px">世界书</button><span id="after"></span></div></body>', { pretendToBeVisual: true });
    const { window: win } = dom, doc = win.document;
    const viewport = new win.EventTarget();
    Object.assign(viewport, { height: 768, width: 1024, offsetTop: 0, offsetLeft: 0 });
    Object.defineProperty(win, 'visualViewport', { value: viewport });
    win.HTMLElement.prototype.getBoundingClientRect = function () { return { width: this.dataset.large ? 700 : 48, height: 40 }; };
    let value = raw, writes = 0;
    const loom = { getState(id, key) { assert.equal(key, 'preferences-v1'); return value; }, setState(id, key, next) { value = structuredClone(next); writes++; } };
    const mount = () => createHub({ document: doc, window: win, loom });
    const hub = mount();
    const click = text => [...doc.querySelectorAll('button')].find(el => el.textContent === text).click();
    const flush = () => new Promise(resolve => setTimeout(resolve, 15));
    return { win, doc, hub, mount, click, flush, get writes() { return writes; }, get stored() { return value; }, close() { hub.destroy(); dom.window.close(); } };
}

test('normalizes corrupt memory and preserves same script distinct titled buttons', () => {
    const state = normalizeState({ mode: 'bad', y: 2, items: [null, { kind:'script', value:'a', title:'A' }, { kind:'script', value:'a', title:'B' }, { kind:'script', value:'a', title:'A' }] });
    assert.equal(state.mode, 'both'); assert.equal(state.dock.y, 1); assert.equal(state.items.length, 2);
});

test('automatically houses marked node, preserves handlers, restores exact DOM and styles', async () => {
    const f = fixture();
    try {
        const button = f.doc.getElementById('world');
        assert.ok(button.closest('.hub-slot'));
        const dialog = f.doc.createElement('button'); f.doc.body.append(dialog);
        button.addEventListener('click', () => { dialog.textContent = 'opened'; dialog.focus(); });
        f.click('收纳'); button.click();
        assert.equal(dialog.textContent, 'opened'); assert.equal(f.doc.activeElement, dialog);
        assert.equal(f.doc.querySelector('.hub-panel').hidden, true);
        const savedWrites = f.writes; await f.flush(); assert.equal(f.writes, savedWrites, 'observer converges without repeated saves');
        f.hub.destroy();
        assert.equal(button.parentElement.id, 'origin'); assert.equal(button.nextElementSibling.id, 'after');
        assert.equal(button.getAttribute('style'), 'position:fixed;right:12px');
        assert.equal(f.doc.querySelector('[data-floating-hub]'), null); assert.equal(f.doc.querySelector('.loom-hub-input'), null);
        const late = f.doc.createElement('button'); late.dataset.loomLauncher = 'late'; f.doc.body.append(late); await f.flush(); assert.equal(late.parentNode, f.doc.body);
        assert.equal(f.hub.capture(late), false);
    } finally { f.close(); }
});

test('release is persistent opt-out and manual capture restores automatic eligibility', async () => {
    const f = fixture();
    try {
        f.click('释放'); await f.flush();
        const button = f.doc.getElementById('world'); assert.equal(button.parentElement.id, 'origin');
        f.hub.destroy(); const second = f.mount();
        assert.equal(button.parentElement.id, 'origin'); assert.equal(second.capture(button), true);
        assert.equal(second.getState().released.length, 0); second.destroy();
    } finally { f.close(); }
});

test('rejects large containers, nested controls, ambiguous identities and unmarked auto candidates', () => {
    const f = fixture();
    try {
        const make = (html) => { const wrap=f.doc.createElement('div'); wrap.innerHTML=html; const node=wrap.firstElementChild; f.doc.body.append(node); return node; };
        const large = make('<button id="large" data-large="1">large</button>');
        assert.equal(f.hub.capture(large), false);
        assert.equal(f.hub.capture(make('<div role="button" id="container"><textarea></textarea></div>')), false);
        const a=make('<button class="shared" title="same">A</button>'); make('<button class="shared" title="same">B</button>');
        assert.equal(f.hub.capture(a), false);
        const ordinary=make('<button id="ordinary">ordinary</button>'); f.hub.reconcile(); assert.equal(ordinary.parentNode, f.doc.body);
        assert.equal(f.hub.capture(ordinary), true);
        assert.equal(fingerprint(ordinary).kind, 'id');
    } finally { f.close(); }
});

test('search, ordering, modes and position survive reactivation', () => {
    const f = fixture();
    try {
        const other = f.doc.createElement('button'); other.id='other'; other.title='其他'; other.textContent='other'; f.doc.body.append(other); assert.ok(f.hub.capture(other));
        other.dispatchEvent(new f.win.KeyboardEvent('keydown',{key:'ArrowLeft',altKey:true,bubbles:true})); assert.equal(f.hub.getState().items[0].value, 'other');
        const search=f.doc.querySelector('[type="search"]'); search.value='世界'; search.dispatchEvent(new f.win.Event('input'));
        assert.equal(other.closest('.hub-row').hidden, true);
        const mode=f.doc.querySelector('select'); mode.value='input'; mode.dispatchEvent(new f.win.Event('change'));
        assert.equal(f.doc.querySelector('.hub-edge').hidden, true);
        const edge=f.doc.querySelector('.hub-edge');
        edge.dispatchEvent(new f.win.MouseEvent('pointerdown',{button:0,bubbles:true,cancelable:true,clientX:1000,clientY:300}));
        f.win.dispatchEvent(new f.win.MouseEvent('pointermove',{bubbles:true,cancelable:true,clientX:10,clientY:200}));
        f.win.dispatchEvent(new f.win.MouseEvent('pointerup',{bubbles:true,cancelable:true,clientX:10,clientY:200}));
        assert.equal(f.hub.getState().dock.side,'left');
        f.hub.destroy(); const second=f.mount();
        assert.equal(second.getState().mode,'input'); assert.equal(second.getState().dock.side,'left'); assert.ok(second.getState().dock.y > 0.1 && second.getState().dock.y < 0.4);
        assert.equal(second.getState().items[0].value,'other');
        f.doc.getElementById('send_form').remove(); second.reconcile(); assert.equal(f.doc.querySelector('.hub-edge').hidden,false); second.destroy();
        assert.equal(other.getAttribute('style'),null);
    } finally { f.close(); }
});

test('edge handle drags to the nearest side and toggles the tall toolbar by click', () => {
    const f=fixture();
    try {
        const edge=f.doc.querySelector('.hub-edge'), panel=f.doc.querySelector('.hub-panel'), root=f.doc.querySelector('[data-floating-hub]');
        assert.equal(panel.hidden,true); assert.equal(root.dataset.open,'false');
        edge.dispatchEvent(new f.win.MouseEvent('pointerdown',{button:0,bubbles:true,cancelable:true,clientX:990,clientY:200}));
        f.win.dispatchEvent(new f.win.MouseEvent('pointermove',{bubbles:true,cancelable:true,clientX:15,clientY:600}));
        f.win.dispatchEvent(new f.win.MouseEvent('pointerup',{bubbles:true,cancelable:true,clientX:15,clientY:600}));
        edge.click(); assert.equal(panel.hidden,true,'drag must not be mistaken for activation');
        assert.equal(f.hub.getState().dock.side,'left'); assert.ok(f.hub.getState().dock.y > 0.6);
        edge.click(); assert.equal(panel.hidden,false); assert.equal(root.dataset.open,'true');
        assert.equal(panel.dataset.side,'left'); assert.equal(Number.parseFloat(panel.style.height)>0,true);
        edge.click(); assert.equal(panel.hidden,true); assert.equal(root.dataset.open,'false');
    } finally { f.close(); }
});

test('long press reorders without activating; a later short click activates', async () => {
    const f=fixture();
    try {
        let activated=0;
        const other=f.doc.createElement('button'); other.id='other'; other.title='其他'; other.textContent='other'; other.addEventListener('click',()=>activated++); f.doc.body.append(other);
        f.hub.capture(other); f.doc.querySelector('.hub-edge').click();
        const first=f.doc.getElementById('world'), row=other.closest('.hub-row');
        row.getBoundingClientRect=()=>({left:100,right:160,width:60,height:44});
        first.dispatchEvent(new f.win.MouseEvent('pointerdown',{button:0,bubbles:true,clientX:20,clientY:20}));
        await new Promise(resolve=>setTimeout(resolve,470));
        f.win.dispatchEvent(new f.win.MouseEvent('pointermove',{bubbles:true,cancelable:true,clientX:130,clientY:20}));
        f.win.dispatchEvent(new f.win.MouseEvent('pointerup',{bubbles:true,clientX:130,clientY:20}));
        first.click();
        assert.equal(f.hub.getState().items[1].value,'world-book-manager');
        assert.equal(f.doc.querySelector('.hub-panel').hidden,false);
        assert.equal(activated,0);
        other.click(); assert.equal(activated,1);
        assert.equal(f.doc.querySelector('.hub-panel').hidden,true);
        assert.equal(f.doc.querySelector('[data-up]'),null);
    } finally { f.close(); }
});

test('capture cancels with Escape and button, and intercepts captured click before owner action', () => {
    const f = fixture();
    try {
        let activated=0; const manual=f.doc.createElement('button'); manual.id='manual'; f.doc.body.append(manual); manual.addEventListener('click',()=>activated++);
        f.click('捕获入口'); f.doc.dispatchEvent(new f.win.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
        assert.equal(f.doc.querySelector('.hub-banner').hidden,true); manual.click(); assert.equal(activated,1);
        f.click('捕获入口'); f.click('取消捕获'); assert.equal(f.doc.querySelector('.hub-banner').hidden,true);
        f.click('捕获入口'); manual.click(); assert.equal(activated,1); assert.ok(manual.closest('.hub-slot'));
        f.doc.querySelector('.hub-edge').click(); f.doc.dispatchEvent(new f.win.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
        assert.equal(f.doc.querySelector('.hub-panel').hidden,true);
    } finally { f.close(); }
});

test('owner removal and recreation recover current node without resurrecting stale node', async () => {
    const f = fixture();
    try {
        const old=f.doc.getElementById('world'); old.remove();
        const rebuilt=f.doc.createElement('button'); rebuilt.dataset.loomLauncher='world-book-manager'; rebuilt.title='世界书新版'; rebuilt.style.cssText='position:fixed;left:22px';
        f.doc.getElementById('origin').append(rebuilt); await f.flush();
        assert.ok(rebuilt.closest('.hub-slot')); assert.equal(old.isConnected,false); assert.equal(f.doc.querySelectorAll('.hub-row').length,1);
        f.hub.destroy(); assert.equal(rebuilt.parentElement.id,'origin'); assert.equal(rebuilt.style.left,'22px');
        assert.equal(old.isConnected,false);
    } finally { f.close(); }
});

test('owner removed parent and moved node do not leave stale rows or overwrite owner style', async () => {
    const f=fixture();
    try {
        const old=f.doc.getElementById('world'); f.doc.getElementById('origin').remove(); await f.flush();
        assert.equal(old.isConnected,false); assert.equal(f.doc.querySelectorAll('.hub-row').length,0);
        const moved=f.doc.createElement('button'); moved.id='move'; f.doc.body.append(moved); f.hub.capture(moved);
        f.doc.body.append(moved); moved.style.cssText='color:red'; await f.flush();
        // Memory normally recaptures a moved node. Explicit release restores owner style only when no longer housed.
        f.hub.destroy(); assert.equal(moved.parentNode,f.doc.body); assert.equal(moved.style.color, 'red');
    } finally { f.close(); }
});

test('visual viewport shrinks panel and preserves composer pointer focus', () => {
    const f=fixture();
    try {
        const viewport=f.win.visualViewport; Object.assign(viewport,{height:280,width:320,offsetTop:30,offsetLeft:0});
        viewport.dispatchEvent(new f.win.Event('resize'));
        const panel=f.doc.querySelector('.hub-panel'); assert.equal(panel.style.maxHeight,'264px'); assert.equal(panel.style.width,'272px');
        const composer=f.doc.querySelector('textarea'); composer.focus(); const input=f.doc.querySelector('.loom-hub-input');
        const press=new f.win.MouseEvent('pointerdown',{button:0,bubbles:true,cancelable:true}); assert.equal(input.dispatchEvent(press),false);
        input.click(); assert.equal(f.doc.activeElement,composer); assert.equal(panel.hidden,false);
    } finally { f.close(); }
});

test('transparent host theme cannot make panels, banner or controls see-through', () => {
    const f=fixture();
    try {
        f.doc.documentElement.style.setProperty('--SmartThemeBlurTintColor','rgba(255,255,255,0.02)');
        f.doc.documentElement.style.setProperty('--SmartThemeBodyColor','#000');
        const panel=f.doc.querySelector('.hub-panel'), banner=f.doc.querySelector('.hub-banner');
        assert.equal(f.win.getComputedStyle(panel).backgroundColor,'rgb(32, 32, 36)');
        assert.equal(f.win.getComputedStyle(panel).color,'rgb(242, 242, 245)');
        assert.equal(f.win.getComputedStyle(panel).opacity,'1');
        assert.equal(f.win.getComputedStyle(banner).backgroundColor,'rgb(42, 42, 48)');
        const edge=f.doc.querySelector('.hub-edge'), search=f.doc.querySelector('.hub-search');
        assert.equal(f.win.getComputedStyle(edge).backgroundColor,'rgb(42, 42, 48)');
        assert.equal(f.win.getComputedStyle(edge).opacity,'0.38');
        assert.equal(f.win.getComputedStyle(edge).minHeight,'44px');
        assert.equal(f.win.getComputedStyle(search).fontSize,'16px');
    } finally {f.close();}
});
