/** Standalone DOM integration: original nodes and listeners stay intact. No bundled dependencies. */
const KEY = 'preferences-v1';
const ACTION = 'button, a[href], [role="button"], input[type="button"]';
const CANDIDATES = ACTION + ', [script_id], [data-script-id]';
const MODES = ['both', 'edge', 'input'];
const clean = value => typeof value === 'string' ? value.trim().slice(0, 200) : '';
const label = el => clean(el.getAttribute('title') || el.getAttribute('aria-label') || el.textContent) || '扩展入口';

export function normalizeState(raw) {
    const state = raw && typeof raw === 'object' ? raw : {};
    const seen = new Set();
    const items = (Array.isArray(state.items) ? state.items : []).slice(0, 200).filter(item => {
        if (!item || !['launcher', 'id', 'script', 'class'].includes(item.kind) || !clean(item.value)) return false;
        const key = item.kind + ':' + clean(item.value) + (['script', 'class'].includes(item.kind) ? ':' + clean(item.title) : '');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    }).map(item => ({ kind: item.kind, value: clean(item.value), title: clean(item.title), name: clean(item.name) || '扩展入口' }));
    return { version: 1, mode: MODES.includes(state.mode) ? state.mode : 'both',
        side: state.side === 'left' ? 'left' : 'right',
        y: Number.isFinite(state.y) ? Math.min(1, Math.max(0, state.y)) : 0.55,
        items, released: Array.isArray(state.released) ? [...new Set(state.released.filter(x => typeof x === 'string').map(clean))].slice(0, 200) : [] };
}

export function fingerprint(el) {
    const title = clean(el.getAttribute('title') || el.getAttribute('aria-label'));
    const launcher = clean(el.getAttribute('data-loom-launcher'));
    if (launcher) return { kind: 'launcher', value: launcher, title };
    if (el.id) return { kind: 'id', value: clean(el.id), title };
    const script = el.closest('[script_id], [data-script-id]');
    if (script && title) return { kind: 'script', value: clean(script.getAttribute('script_id') || script.getAttribute('data-script-id')), title };
    const classes = [...el.classList].filter(x => !/^(active|open|show|hover|focus|selected)$/i.test(x)).sort();
    if (classes.length && title) return { kind: 'class', value: classes.join(' '), title };
    return null;
}
const identity = fp => fp.kind + ':' + fp.value + (['script', 'class'].includes(fp.kind) ? ':' + fp.title : '');
const same = (a, b) => !!a && !!b && identity(a) === identity(b);

export function isSmallLauncher(el, win, root) {
    if (!el || el.nodeType !== 1 || root?.contains(el) || !el.matches(CANDIDATES)) return false;
    if (el.matches('html, body, form, input:not([type="button"])') || el.isContentEditable) return false;
    if (el.querySelector('input, textarea, select, form, button, [role="button"], a[href]')) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 12 || rect.height < 12 || rect.width > 180 || rect.height > 140) return false;
    const style = win.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
}

export function createHub({ id = 'floating-hub', document: doc = globalThis.document, window: win = globalThis.window, loom = globalThis.Loom } = {}) {
    if (!doc?.body || !loom?.getState || !loom?.setState) throw new Error('悬浮收纳需要 DOM 和 Loom.getState/setState');
    let prefs = normalizeState(loom.getState(id, KEY));
    const records = new Map();
    const disposers = [];
    let stopped = false, queued = false, capturing = false, open = false, opener = null;
    const root = doc.createElement('div');
    root.id = 'loom-floating-hub';
    root.setAttribute('data-floating-hub', '');
    const style = doc.createElement('style');
    style.textContent = ":where(#loom-floating-hub), .loom-hub-input { color:#f2f2f5; font:14px sans-serif; color-scheme:dark; }\n#loom-floating-hub [hidden] { display:none !important; }\n#loom-floating-hub button, #loom-floating-hub select, #loom-floating-hub input, .loom-hub-input { color:inherit; background:#2a2a30; border:1px solid var(--SmartThemeBorderColor,#777); border-radius:8px; min-height:44px; padding:8px; font:inherit; }\n#loom-floating-hub button:focus-visible, .loom-hub-input:focus-visible { outline:2px solid var(--SmartThemeQuoteColor,#8cf); outline-offset:2px; }\n#loom-floating-hub .hub-edge { position:fixed; z-index:30020; touch-action:manipulation; }\n#loom-floating-hub .hub-panel { position:fixed; z-index:30021; box-sizing:border-box; padding:12px; width:min(360px,calc(100vw - 24px)); overflow:auto; overscroll-behavior:contain; border:1px solid var(--SmartThemeBorderColor,#777); border-radius:12px; background:#202024; color:#f2f2f5; opacity:1; isolation:isolate; box-shadow:0 4px 20px #0006; }\n#loom-floating-hub .hub-tools, #loom-floating-hub .hub-row { display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin:6px 0; }\n#loom-floating-hub .hub-slot { flex:1; min-width:90px; }\n#loom-floating-hub .hub-search { box-sizing:border-box; width:100%; font-size:16px; }\n#loom-floating-hub .hub-banner { position:fixed; z-index:30030; left:12px; right:12px; top:12px; padding:10px; background:#2a2a30; border:2px solid var(--SmartThemeQuoteColor,#8cf); }\n.loom-hub-input { flex:0 0 auto; touch-action:manipulation; }";
    root.append(style);
    const on = (target, event, handler, options) => {
        target.addEventListener(event, handler, options);
        disposers.push(() => target.removeEventListener(event, handler, options));
    };
    const make = (tag, text, parent, cls) => {
        const el = doc.createElement(tag);
        if (text) el.textContent = text;
        if (cls) el.className = cls;
        parent?.append(el);
        return el;
    };
    const button = (text, parent, handler) => {
        const el = make('button', text, parent);
        el.type = 'button';
        el.addEventListener('click', handler);
        return el;
    };
    const edge = button('收纳', root, event => toggle(event.currentTarget));
    edge.className = 'hub-edge';
    edge.title = '打开扩展收纳（可用键盘）';
    const input = button('收纳', null, event => toggle(event.currentTarget));
    input.className = 'loom-hub-input';
    input.setAttribute('aria-label', '打开扩展收纳');
    // A pointer press should not blur the composer or dismiss its soft keyboard.
    on(input, 'pointerdown', event => { if (event.button === 0) event.preventDefault(); });
    const panel = make('section', '', root, 'hub-panel');
    panel.id = 'loom-floating-hub-panel';
    panel.setAttribute('aria-label', '扩展收纳');
    panel.setAttribute('role', 'region');
    panel.hidden = true;
    for (const el of [edge, input]) { el.setAttribute('aria-controls', panel.id); el.setAttribute('aria-expanded', 'false'); }
    const tools = make('div', '', panel, 'hub-tools');
    button('捕获入口', tools, () => setCapture(true));
    button('关闭', tools, () => toggle(null, false));
    const mode = make('select', '', tools);
    mode.setAttribute('aria-label', '入口模式');
    for (const [value, text] of [['both', '两个入口'], ['edge', '仅边缘'], ['input', '仅输入栏']]) {
        const option = make('option', text, mode); option.value = value;
    }
    mode.value = prefs.mode;
    on(mode, 'change', () => { prefs.mode = mode.value; save(); layout(); });
    const position = make('div', '', panel, 'hub-tools');
    button('移到左侧', position, () => { prefs.side = 'left'; save(); layout(); });
    button('移到右侧', position, () => { prefs.side = 'right'; save(); layout(); });
    const height = make('input', '', position);
    height.type = 'range'; height.min = '0'; height.max = '100'; height.value = String(prefs.y * 100);
    height.setAttribute('aria-label', '边缘入口高度');
    on(height, 'input', () => { prefs.y = Number(height.value) / 100; save(); layout(); });
    const search = make('input', '', panel, 'hub-search');
    search.type = 'search'; search.placeholder = '搜索已收纳入口'; search.setAttribute('aria-label', '搜索已收纳入口');
    on(search, 'input', filter);
    const list = make('div', '', panel);
    const status = make('p', '', panel);
    status.setAttribute('role', 'status');
    const banner = make('div', '', root, 'hub-banner');
    make('span', '捕获模式：点击小型按钮，或按 Escape 取消。', banner);
    button('取消捕获', banner, () => setCapture(false));
    banner.hidden = true;
    doc.body.append(root);

    function save() {
        if (stopped) return;
        try { loom.setState(id, KEY, structuredClone(prefs)); }
        catch (error) { status.textContent = '记忆保存失败：' + error.message; }
    }
    function focusEntry() {
        const target = opener?.isConnected && !opener.hidden ? opener : (!input.hidden && input.isConnected ? input : edge);
        target.focus();
    }
    function toggle(source, force = !open) {
        open = force;
        if (source) opener = source;
        panel.hidden = !open;
        for (const el of [edge, input]) el.setAttribute('aria-expanded', String(open));
        if (!open && panel.contains(doc.activeElement)) focusEntry();
        // Pointer opening leaves composer focus in place; keyboard opening supports normal Tab navigation.
        if (open && !doc.activeElement?.matches('textarea, [contenteditable="true"]')) search.focus();
        layout();
    }
    function setCapture(value) {
        capturing = value; banner.hidden = !value;
        if (value) { toggle(null, false); banner.querySelector('button').focus(); }
        else if (banner.contains(doc.activeElement)) focusEntry();
    }
    function layout() {
        const viewport = win.visualViewport;
        const top = viewport?.offsetTop || 0, left = viewport?.offsetLeft || 0;
        const vh = viewport?.height || win.innerHeight, vw = viewport?.width || win.innerWidth;
        const inputHost = doc.querySelector('[data-loom-input-actions], #send_but_sheld, #send_form');
        if (inputHost && !inputHost.contains(input)) inputHost.append(input);
        if (!inputHost) input.remove();
        // Edge is a recovery route if the host input anchor is absent.
        edge.hidden = prefs.mode === 'input' && !!inputHost;
        input.hidden = prefs.mode === 'edge';
        edge.style.top = Math.round(top + 8 + prefs.y * Math.max(0, vh - 52)) + 'px';
        edge.style.left = Math.round(left + (prefs.side === 'left' ? 4 : Math.max(4, vw - 52))) + 'px';
        const width = Math.min(360, Math.max(0, vw - 24));
        panel.style.width = width + 'px';
        panel.style.left = Math.round(left + (prefs.side === 'left' ? 12 : Math.max(12, vw - width - 12))) + 'px';
        panel.style.top = Math.round(top + 12 + prefs.y * Math.max(0, vh - Math.min(panel.scrollHeight || 400, vh - 24) - 24)) + 'px';
        panel.style.maxHeight = Math.max(0, vh - 24) + 'px';
        banner.style.top = top + 12 + 'px';
    }
    function candidates() {
        return [...doc.querySelectorAll(CANDIDATES)].filter(el => !root.contains(el) && el !== input);
    }
    function matches(fp) { return candidates().filter(el => same(fingerprint(el), fp)); }
    function capture(el, remembered) {
        if (stopped) return false;
        if (!isSmallLauncher(el, win, root) || el === input) return false;
        const fp = fingerprint(el);
        if (!fp || matches(fp).length !== 1) { status.textContent = '无法唯一识别这个按钮，请提供稳定 data-loom-launcher 或 id。'; return false; }
        const key = identity(fp);
        if (records.has(key)) return false;
        let item = prefs.items.find(x => same(x, fp));
        if (!item) { item = { ...fp, name: label(el) }; prefs.items.push(item); }
        if (!remembered) prefs.released = prefs.released.filter(x => x !== key);
        const marker = doc.createComment('floating-hub: original position');
        const parent = el.parentNode, next = el.nextSibling;
        parent.insertBefore(marker, el);
        const record = { el, marker, parent, next, style: el.getAttribute('style'), row: null };
        records.set(key, record);
        // Override only while housed. Full original inline style (including absence) is restored.
        for (const [prop, value] of Object.entries({position:'static', inset:'auto', transform:'none', margin:'0', width:'auto', height:'auto', maxWidth:'100%', zIndex:'auto'})) {
            el.style.setProperty(prop.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), value, 'important');
        }
        render(); save(); return true;
    }
    function restore(record) {
        const { el, marker, parent, next } = record;
        // A connected node moved out by its owner is no longer ours to restyle.
        if (root.contains(el) || !el.isConnected) {
            if (record.style === null) el.removeAttribute('style'); else el.setAttribute('style', record.style);
        }
        // Do not resurrect a node deliberately removed by its owner.
        if (root.contains(el)) {
            if (marker.parentNode) marker.replaceWith(el);
            else parent.insertBefore(el, next?.parentNode === parent ? next : null);
        }
        marker.remove(); record.row?.remove();
    }
    function release(key) {
        if (stopped) return;
        const record = records.get(key);
        const item = prefs.items.find(x => identity(x) === key);
        if (record) { restore(record); records.delete(key); }
        prefs.items = prefs.items.filter(x => identity(x) !== key);
        if (item?.kind === 'launcher') prefs.released = [...new Set([...prefs.released, key])];
        save(); render();
    }
    function move(key, delta) {
        const index = prefs.items.findIndex(item => identity(item) === key), target = index + delta;
        if (index < 0 || target < 0 || target >= prefs.items.length) return;
        [prefs.items[index], prefs.items[target]] = [prefs.items[target], prefs.items[index]];
        save(); render();
        records.get(key)?.row?.querySelector(delta < 0 ? '[data-up]' : '[data-down]')?.focus();
    }
    function render() {
        // Keep original launcher nodes mounted even when rows are reordered.
        for (const item of prefs.items) {
            const key = identity(item), record = records.get(key);
            if (!record) continue;
            if (!record.row) {
                const row = make('div', '', list, 'hub-row');
                row.dataset.name = item.name;
                const slot = make('div', '', row, 'hub-slot'); slot.append(record.el);
                const up = button('↑', row, () => move(key, -1)); up.setAttribute('aria-label', item.name + ' 上移'); up.dataset.up = '';
                const down = button('↓', row, () => move(key, 1)); down.setAttribute('aria-label', item.name + ' 下移'); down.dataset.down = '';
                button('释放', row, () => release(key)).setAttribute('aria-label', '释放 ' + item.name);
                record.row = row;
            }
            list.append(record.row);
        }
        filter(); layout();
    }
    function filter() {
        const query = search.value.trim().toLocaleLowerCase();
        let count = 0;
        for (const record of records.values()) { record.row.hidden = !label(record.el).toLocaleLowerCase().includes(query) && !record.row.dataset.name.toLocaleLowerCase().includes(query); if (!record.row.hidden) count++; }
        status.textContent = count + ' 个入口；记忆 ' + prefs.items.length + ' 个。未出现的入口将在重建后恢复。';
    }
    function reconcile() {
        if (stopped) return;
        for (const [key, record] of records) {
            if (!root.contains(record.el) || !record.marker.isConnected) { restore(record); records.delete(key); }
        }
        const all = candidates();
        for (const item of [...prefs.items]) {
            if (records.has(identity(item))) continue;
            const found = all.filter(el => same(fingerprint(el), item));
            if (found.length === 1) capture(found[0], true);
        }
        for (const el of all) {
            const fp = fingerprint(el);
            if (fp?.kind !== 'launcher' || !el.matches(ACTION) || prefs.released.includes(identity(fp)) || records.has(identity(fp))) continue;
            // Do not auto-capture a duplicate marker, or a container merely carrying a marker.
            if (all.filter(other => same(fingerprint(other), fp)).length === 1) capture(el, true);
        }
        layout();
    }
    on(doc, 'click', event => {
        if (!capturing || root.contains(event.target) || event.target === input) return;
        const el = event.target.closest?.(CANDIDATES);
        event.preventDefault(); event.stopImmediatePropagation();
        if (capture(el, false)) { setCapture(false); toggle(edge, true); }
        else { banner.querySelector('span').textContent = '只接受唯一可识别的小型按钮；请选择其他入口，或取消。'; }
    }, true);
    // Bubble after the original launcher handler; never cancel its action.
    on(list, 'click', event => {
        if ([...records.values()].some(record => record.el.contains(event.target))) {
            open = false; panel.hidden = true;
            for (const el of [edge, input]) el.setAttribute('aria-expanded', 'false');
            // Keep focus if the action opened a dialog; otherwise return to the entry.
            if (panel.contains(doc.activeElement)) focusEntry();
        }
    });
    on(doc, 'keydown', event => {
        if (event.key === 'Escape') { if (capturing) { setCapture(false); focusEntry(); } else if (open) toggle(null, false); }
    });
    on(win, 'resize', layout);
    if (win.visualViewport) { on(win.visualViewport, 'resize', layout); on(win.visualViewport, 'scroll', layout); }
    const observer = new win.MutationObserver(mutations => {
        if (stopped || queued || mutations.every(m => root.contains(m.target) || m.target === input)) return;
        queued = true;
        win.queueMicrotask(() => { queued = false; reconcile(); });
    });
    observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-loom-launcher', 'title', 'id', 'class'] });
    reconcile();
    return {
        capture: el => capture(el, false), release, reconcile,
        getState: () => structuredClone(prefs),
        destroy() {
            if (stopped) return;
            stopped = true; capturing = false; observer.disconnect();
            for (const dispose of disposers) dispose();
            for (const record of records.values()) restore(record);
            records.clear(); input.remove(); root.remove();
        },
    };
}

let hub;
export default {
    activate({ id }) { hub?.destroy(); hub = createHub({ id }); },
    deactivate() { hub?.destroy(); hub = null; },
};
