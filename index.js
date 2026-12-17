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
        if (!item || !['launcher', 'id', 'script', 'class', 'registered'].includes(item.kind) || !clean(item.value)) return false;
        const key = item.kind + ':' + clean(item.value) + (['script', 'class'].includes(item.kind) ? ':' + clean(item.title) : '');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    }).map(item => ({ kind: item.kind, value: clean(item.value), title: clean(item.title), name: clean(item.name) || '扩展入口' }));
    const legacySide = state.side === 'left' ? 'left' : 'right';
    const dock = state.dock && typeof state.dock === 'object' ? state.dock : {};
    return { version: 2, mode: MODES.includes(state.mode) ? state.mode : 'both',
        dock: { side: dock.side === 'left' || dock.side === 'right' ? dock.side : legacySide,
            y: Number.isFinite(dock.y) ? Math.min(1, Math.max(0, dock.y)) : Number.isFinite(state.y) ? Math.min(1, Math.max(0, state.y)) : 0.5 },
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
    let focusedKey = '', suppressEdgeClick = false, suppressSwipeClick = false;
    let edgePointer = null, listPointer = null;
    let dragTimer = null, scrollFrame = null;
    const root = doc.createElement('div');
    root.id = 'loom-floating-hub';
    root.dataset.open = 'false';
    root.setAttribute('data-floating-hub', '');
    const style = doc.createElement('style');
    style.textContent = ":where(#loom-floating-hub), .loom-hub-input { color:#f2f2f5; font:14px sans-serif; color-scheme:dark; }\n#loom-floating-hub [hidden] { display:none !important; }\n#loom-floating-hub button, #loom-floating-hub select, #loom-floating-hub input, .loom-hub-input { color:inherit; background:#2a2a30; border:1px solid var(--SmartThemeBorderColor,#777); border-radius:8px; min-height:44px; padding:8px; font:inherit; }\n#loom-floating-hub button:focus-visible, .loom-hub-input:focus-visible { outline:2px solid var(--SmartThemeQuoteColor,#8cf); outline-offset:2px; }\n#loom-floating-hub .hub-edge { position:fixed; z-index:30020; touch-action:none; opacity:.38; transition:opacity .18s ease; }\n#loom-floating-hub .hub-edge:hover, #loom-floating-hub .hub-edge:focus-visible, #loom-floating-hub[data-open=true] .hub-edge { opacity:1; }\n#loom-floating-hub .hub-panel { position:fixed; z-index:30021; box-sizing:border-box; padding:6px; width:min(90vw,720px); height:58px; overflow:hidden; overscroll-behavior:contain; border:1px solid var(--SmartThemeBorderColor,#777); border-radius:12px; background:#202024; color:#f2f2f5; opacity:1; isolation:isolate; box-shadow:0 4px 20px #0006; }\n#loom-floating-hub .hub-panel[data-side=left] { border-top-left-radius:0; border-bottom-left-radius:0; }\n#loom-floating-hub .hub-panel[data-side=right] { border-top-right-radius:0; border-bottom-right-radius:0; }\n#loom-floating-hub .hub-tools, #loom-floating-hub .hub-row { display:flex; gap:6px; align-items:center; flex-wrap:nowrap; margin:0; }\n#loom-floating-hub .hub-row[data-focused=true] { outline:2px solid var(--SmartThemeQuoteColor,#8cf); outline-offset:1px; }\n#loom-floating-hub .hub-slot { flex:0 0 auto; min-width:48px; }\n#loom-floating-hub .hub-slot > * { min-width:44px; }\n#loom-floating-hub .hub-search { box-sizing:border-box; width:100%; font-size:16px; }\n#loom-floating-hub .hub-swipe-hint { display:none; }\n#loom-floating-hub .hub-list { display:flex; gap:6px; overflow-x:auto; overflow-y:hidden; touch-action:pan-x; scrollbar-width:none; }\n#loom-floating-hub .hub-banner { position:fixed; z-index:30030; left:12px; right:12px; top:12px; padding:10px; background:#2a2a30; border:2px solid var(--SmartThemeQuoteColor,#8cf); }\n.loom-hub-input { flex:0 0 auto; touch-action:manipulation; }";
    style.textContent += `
#loom-floating-hub .hub-bar { display:flex; gap:6px; height:44px; align-items:center; }
#loom-floating-hub .hub-list { flex:1; min-width:0; padding:0 2px; }
#loom-floating-hub .hub-row { flex:0 0 auto; max-width:160px; height:44px; touch-action:none; user-select:none; }
#loom-floating-hub .hub-slot { max-width:160px; overflow:hidden; }
#loom-floating-hub .hub-slot > * { box-sizing:border-box; height:44px !important; max-height:44px !important; min-height:44px; max-width:150px; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
#loom-floating-hub .hub-edge { width:48px; height:58px; padding:0; }
#loom-floating-hub .hub-row[data-dragging=true] { opacity:.55; outline:2px dashed #8cf; }
#loom-floating-hub .hub-settings { position:fixed; z-index:30025; box-sizing:border-box; width: min(360px, calc(100vw - 24px)); padding:12px; overflow:auto; border:1px solid #777; border-radius:12px; background:#202024; }
#loom-floating-hub .hub-tools { flex-wrap:wrap; margin-bottom:8px; }
#loom-floating-hub .hub-manage-row { display:flex; justify-content:space-between; gap:8px; margin-top:8px; align-items:center; }
#loom-floating-hub .hub-empty { white-space:nowrap; opacity:.7; }
#loom-floating-hub .hub-status { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
`;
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
    const edge = button('收纳', root, event => {
        if (suppressEdgeClick) { suppressEdgeClick = false; event.preventDefault(); return; }
        toggle(event.currentTarget);
    });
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
    const bar = make('div', '', panel, 'hub-bar');
    const list = make('div', '', bar, 'hub-list');
    list.setAttribute('aria-label', '扩展入口：长按拖动排序；Alt 加方向键排序');
    list.tabIndex = 0;
    const settings = make('section', '', root, 'hub-settings');
    settings.hidden = true;
    settings.setAttribute('aria-label', '收纳管理');
    const manage = button('⋯', bar, () => {
        settings.hidden = !settings.hidden;
        manage.setAttribute('aria-expanded', String(!settings.hidden));
        if (!settings.hidden) search.focus();
    });
    manage.setAttribute('aria-label', '管理收纳');
    manage.setAttribute('aria-expanded', 'false');
    const tools = make('div', '', settings, 'hub-tools');
    button('捕获入口', tools, () => setCapture(true));
    button('关闭管理', tools, () => { settings.hidden = true; manage.setAttribute('aria-expanded', 'false'); manage.focus(); });
    const mode = make('select', '', tools);
    mode.setAttribute('aria-label', '入口模式');
    for (const [value, text] of [['both', '两个入口'], ['edge', '仅边缘'], ['input', '仅输入栏']]) {
        const option = make('option', text, mode); option.value = value;
    }
    mode.value = prefs.mode;
    on(mode, 'change', () => { prefs.mode = mode.value; save(); layout(); });
    const swipeHint = make('p', '短按打开，长按拖动排序；Alt + 方向键也可排序。', settings);
    swipeHint.setAttribute('aria-live', 'polite');
    const search = make('input', '', settings, 'hub-search');
    search.type = 'search'; search.placeholder = '搜索已收纳入口'; search.setAttribute('aria-label', '搜索已收纳入口');
    on(search, 'input', filter);
    const management = make('div', '', settings);
    const status = make('p', '', panel, 'hub-status');
    status.setAttribute('role', 'status');
    const empty = make('span', '暂无入口', bar, 'hub-empty');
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
        if (!open) { settings.hidden = true; manage.setAttribute('aria-expanded', 'false'); }
        root.dataset.open = String(open);
        for (const el of [edge, input]) el.setAttribute('aria-expanded', String(open));
        if (!open && panel.contains(doc.activeElement)) focusEntry();
        // Pointer opening leaves composer focus in place; keyboard opening focuses the selected entry.
        if (open && !doc.activeElement?.matches('textarea, [contenteditable="true"]')) focusRow();
        layout();
    }
    function visibleRows() { return [...list.querySelectorAll('.hub-row')].filter(row => !row.hidden); }
    function focusRow() {
        const rows = visibleRows();
        const row = rows.find(item => item.dataset.key === focusedKey) ?? rows[0];
        if (row) { focusedKey = row.dataset.key; updateFocused(); row.querySelector('.hub-slot > button, .hub-slot > a, .hub-slot > [role="button"], .hub-slot > input')?.focus({preventScroll:true}); }
        else manage.focus();
    }
    function updateFocused() {
        for (const row of list.querySelectorAll('.hub-row')) row.dataset.focused = String(row.dataset.key === focusedKey);
    }
    function moveFocus(delta) {
        const rows = visibleRows(); if (!rows.length) return;
        const index = rows.findIndex(row => row.dataset.key === focusedKey);
        const next = rows[(Math.max(0,index) + delta + rows.length) % rows.length];
        focusedKey = next.dataset.key; updateFocused(); next.scrollIntoView?.({block:'nearest',inline:'nearest'}); next.querySelector('.hub-slot > button, .hub-slot > a, .hub-slot > [role="button"], .hub-slot > input')?.focus({preventScroll:true});
    }
    function setCapture(value) {
        capturing = value; banner.hidden = !value;
        if (value) { banner.querySelector('span').textContent = '捕获模式：点击小型按钮，或按 Escape 取消。'; banner.querySelector('button').textContent = '取消捕获'; }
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
        const safeY = Math.min(Math.max(0, prefs.dock.y), 1);
        edge.dataset.side = prefs.dock.side; panel.dataset.side = prefs.dock.side;
        edge.style.top = Math.round(top + 8 + safeY * Math.max(0, vh - 56)) + 'px';
        edge.style.left = Math.round(left + (prefs.dock.side === 'left' ? 0 : Math.max(0, vw - (open ? 48 : 18)))) + 'px';
        const width = Math.min(720, Math.max(0, vw - 48));
        panel.style.width = width + 'px';
        panel.style.height = '58px';
        panel.style.left = Math.round(left + (prefs.dock.side === 'left' ? 48 : Math.max(0, vw - width - 48))) + 'px';
        panel.style.top = edge.style.top;
        panel.style.maxHeight = Math.max(0, vh - 16) + 'px';
        settings.style.left = Math.round(left + Math.max(12, Math.min(vw - Math.min(360,vw-24) - 12, prefs.dock.side === 'left' ? 48 : vw - 408))) + 'px';
        settings.style.top = Math.round(top + Math.max(8, Math.min(vh - 240, parseFloat(edge.style.top) - top + 58))) + 'px';
        settings.style.maxHeight = Math.max(0, vh - 24) + 'px';
        banner.style.top = top + 12 + 'px';
    }
    on(edge, 'pointerdown', event => {
        if (event.button !== undefined && event.button !== 0) return;
        edgePointer = { id:event.pointerId, x:event.clientX, y:event.clientY, startX:event.clientX, startY:event.clientY, moved:false };
        edge.setPointerCapture?.(event.pointerId);
    });
    on(win, 'pointermove', event => {
        if (!edgePointer || edgePointer.id !== undefined && event.pointerId !== edgePointer.id) return;
        if (Math.hypot(event.clientX-edgePointer.startX,event.clientY-edgePointer.startY) > 8) edgePointer.moved = true;
        if (!edgePointer.moved) return;
        edgePointer.x = event.clientX; edgePointer.y = event.clientY;
        edge.style.left = Math.round(event.clientX - 24) + 'px';
        edge.style.top = Math.round(event.clientY - 24) + 'px';
        event.preventDefault?.();
    });
    on(win, 'pointerup', event => {
        if (!edgePointer || edgePointer.id !== undefined && event.pointerId !== edgePointer.id) return;
        const drag = edgePointer; edgePointer = null;
        if (!drag.moved) return;
        const viewport = win.visualViewport, top = viewport?.offsetTop || 0, left = viewport?.offsetLeft || 0;
        const vh = viewport?.height || win.innerHeight, vw = viewport?.width || win.innerWidth;
        prefs.dock.side = event.clientX < left + vw / 2 ? 'left' : 'right';
        prefs.dock.y = Math.min(1, Math.max(0, (event.clientY - top - 28) / Math.max(1, vh - 56)));
        suppressEdgeClick = true; win.setTimeout(() => { suppressEdgeClick = false; }, 500);
        save(); layout();
    });
    on(win, 'pointercancel', () => { edgePointer = null; layout(); });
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
        for (const [prop, value] of Object.entries({position:'static', inset:'auto', transform:'none', margin:'0', width:'auto', height:'44px', maxWidth:'100%', zIndex:'auto'})) {
            el.style.setProperty(prop.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), value, 'important');
        }
        render(); save(); return true;
    }
    function restore(record) {
        if (record.registered) { record.row?.remove(); record.el.remove(); return; }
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
        records.get(key)?.el.focus({preventScroll:true});
    }
    function render() {
        // Keep original launcher nodes mounted even when rows are reordered.
        for (const item of prefs.items) {
            const key = identity(item), record = records.get(key);
            if (!record) continue;
            if (!record.row) {
                const row = make('div', '', list, 'hub-row'); row.dataset.key = key;
                row.dataset.name = item.name;
                const slot = make('div', '', row, 'hub-slot'); slot.append(record.el);
                record.row = row;
            }
            list.append(record.row);
        }
        management.replaceChildren();
        for (const [key, record] of records) {
            const row = make('div', '', management, 'hub-manage-row');
            make('span', label(record.el), row);
            button(record.registered ? '移除' : '释放', row, () => release(key));
        }
        empty.hidden = records.size > 0;
        filter(); updateFocused(); layout();
    }
    function filter() {
        const query = search.value.trim().toLocaleLowerCase();
        let count = 0;
        for (const record of records.values()) { record.row.hidden = !label(record.el).toLocaleLowerCase().includes(query) && !record.row.dataset.name.toLocaleLowerCase().includes(query); if (!record.row.hidden) count++; }
        if (!visibleRows().some(row => row.dataset.key === focusedKey)) focusedKey = visibleRows()[0]?.dataset.key ?? '';
        updateFocused();
        status.textContent = count + ' 个入口；记忆 ' + prefs.items.length + ' 个。未出现的入口将在重建后恢复。';
    }
    function reconcile() {
        if (stopped) return;
        let removed = false;
        for (const [key, record] of records) {
            if (!record.registered && (!root.contains(record.el) || !record.marker.isConnected)) { restore(record); records.delete(key); removed = true; }
        }
        if (removed) render();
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
    function finishDrag() {
        win.clearTimeout(dragTimer); dragTimer = null;
        if (scrollFrame) win.cancelAnimationFrame(scrollFrame);
        scrollFrame = null;
        if (listPointer?.dragging) {
            records.get(listPointer.key)?.row?.removeAttribute('data-dragging');
            suppressSwipeClick = true;
            win.setTimeout(() => { suppressSwipeClick = false; }, 500);
            save();
        }
        if (suppressSwipeClick) win.setTimeout(() => { suppressSwipeClick = false; }, 500);
        listPointer = null;
    }
    function dragAt(x) {
        const g = listPointer; if (!g?.dragging) return;
        for (const row of visibleRows()) {
            if (row.dataset.key === g.key) continue;
            const rect = row.getBoundingClientRect();
            if (x >= rect.left && x <= rect.right) {
                const from = prefs.items.findIndex(i => identity(i) === g.key);
                const to = prefs.items.findIndex(i => identity(i) === row.dataset.key);
                if (from !== to) { const [item] = prefs.items.splice(from, 1); prefs.items.splice(to, 0, item); render(); }
                break;
            }
        }
    }
    on(list, 'pointerdown', event => {
        const row = event.target.closest('.hub-row');
        if (event.button !== undefined && event.button !== 0 || !row) return;
        finishDrag();
        listPointer = { id:event.pointerId, x:event.clientX, y:event.clientY, lastX:event.clientX, key:row.dataset.key, dragging:false, scroll:list.scrollLeft };
        dragTimer = win.setTimeout(() => {
            if (!listPointer) return;
            listPointer.dragging = true; row.dataset.dragging = 'true';
            list.setPointerCapture?.(event.pointerId);
            status.textContent = '正在排序，松开保存';
            const scroll = () => {
                if (!listPointer?.dragging) return;
                const r = list.getBoundingClientRect(), x = listPointer.lastX;
                list.scrollLeft += x < r.left + 28 ? -8 : x > r.right - 28 ? 8 : 0;
                dragAt(x); scrollFrame = win.requestAnimationFrame(scroll);
            };
            scrollFrame = win.requestAnimationFrame(scroll);
        }, 450);
    });
    on(win, 'pointermove', event => {
        const g = listPointer; if (!g || event.pointerId !== g.id) return;
        g.lastX = event.clientX;
        if (g.dragging) { event.preventDefault(); dragAt(event.clientX); }
        else if (Math.hypot(event.clientX-g.x,event.clientY-g.y) > 8) {
            win.clearTimeout(dragTimer);
            list.scrollLeft = g.scroll + g.x - event.clientX;
            suppressSwipeClick = true;
        }
    }, {passive:false});
    on(win, 'pointerup', finishDrag);
    on(win, 'pointercancel', finishDrag);
    on(list, 'lostpointercapture', finishDrag);
    on(list, 'contextmenu', event => event.preventDefault());
    on(list, 'dragstart', event => event.preventDefault());
    on(list, 'keydown', event => {
        const delta = ['ArrowLeft','ArrowUp'].includes(event.key) ? -1 : ['ArrowRight','ArrowDown'].includes(event.key) ? 1 : 0;
        if (!delta) return;
        event.preventDefault();
        const key = event.target.closest('.hub-row')?.dataset.key || focusedKey;
        if (event.altKey) { move(key, delta); status.textContent = '入口顺序已保存'; }
        else moveFocus(delta);
    });
    on(list, 'click', event => {
        if (!suppressSwipeClick) return;
        suppressSwipeClick = false; event.preventDefault(); event.stopImmediatePropagation();
    }, true);
    // Bubble after the original launcher handler; never cancel its action.
    on(list, 'click', event => {
        if ([...records.values()].some(record => record.el.contains(event.target))) {
            settings.hidden = true; manage.setAttribute('aria-expanded','false');
            open = false; panel.hidden = true;
            root.dataset.open = 'false';
            for (const el of [edge, input]) el.setAttribute('aria-expanded', 'false');
            // Keep focus if the action opened a dialog; otherwise return to the entry.
            if (panel.contains(doc.activeElement)) focusEntry();
        }
    });
    on(doc, 'keydown', event => {
        if (event.key === 'Escape') { finishDrag(); if (!settings.hidden) { settings.hidden = true; manage.setAttribute('aria-expanded','false'); manage.focus(); } else if (capturing) { setCapture(false); focusEntry(); } else if (open) toggle(null, false); }
    });
    on(win, 'resize', layout);
    if (win.visualViewport) { on(win.visualViewport, 'resize', layout); on(win.visualViewport, 'scroll', layout); }
    const observer = new win.MutationObserver(mutations => {
        if (stopped || queued || mutations.every(m => root.contains(m.target) || m.target === input)) return;
        queued = true;
        win.queueMicrotask(() => { queued = false; reconcile(); });
    });
    observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-loom-launcher', 'title', 'id', 'class'] });
    if (loom.registerCapability && loom.createCapabilityClient) {
        const client = loom.createCapabilityClient(id);
        const entrySchema = {
            type:'object', required:['entryId','name','capabilityId'],
            properties:{ entryId:{type:'string',minLength:1,maxLength:80}, name:{type:'string',minLength:1,maxLength:80},
                shortLabel:{type:'string',minLength:1,maxLength:12}, capabilityId:{type:'string',minLength:1,maxLength:200},
                contractVersion:{type:'integer',minimum:1} }, additionalProperties:false
        };
        const register = (data, context) => {
            if (stopped) throw new Error('收纳已停用');
            const owner = context.caller;
            if (!owner || !data.entryId.trim() || !data.name.trim() || !data.capabilityId.trim()) throw new Error('入口身份、名称和动作不能为空');
            const version = data.contractVersion ?? 1;
            const check = client.inspect(owner, data.capabilityId, {contractVersion:version});
            if (!check.success) throw new Error('入口动作不可用：' + check.error.message);
            const value = JSON.stringify([owner, data.entryId]), key = 'registered:' + value;
            if (value.length > 200 || !records.has(key) && prefs.items.length >= 200) throw new Error('入口身份过长或数量已达上限');
            const previous = records.get(key);
            previous?.row?.remove();
            let item = prefs.items.find(i => identity(i) === key);
            if (!item) { item = {kind:'registered',value,title:'',name:data.name}; prefs.items.push(item); }
            item.name = data.name;
            const el = button(data.shortLabel || data.name, null, async () => {
                el.disabled = true;
                try {
                    const result = await client.call(owner, data.capabilityId, null, {contractVersion:version});
                    if (!stopped && records.get(key)?.el === el && !result.success) {
                        status.textContent = '打开失败：' + result.error.message;
                        banner.querySelector('span').textContent = status.textContent;
                        banner.querySelector('button').textContent = '关闭提示'; banner.hidden = false;
                    }
                } catch (error) {
                    if (!stopped) { banner.querySelector('span').textContent = '打开失败：' + error.message; banner.querySelector('button').textContent = '关闭提示'; banner.hidden = false; }
                } finally { if (!stopped) el.disabled = false; }
            });
            el.title = data.name; el.setAttribute('aria-label', data.name);
            records.set(key, {registered:true,el,row:null,owner,capabilityId:data.capabilityId,version});
            render(); save(); return {entryId:data.entryId};
        };
        loom.registerCapability(id, { id:'launchers.register', name:'登记工具栏入口', contractVersion:1, effects:['write'],
            input:entrySchema, execute:register });
        loom.registerCapability(id, { id:'launchers.unregister', name:'撤销工具栏入口', contractVersion:1, effects:['write'],
            input:{type:'object',required:['entryId'],properties:{entryId:{type:'string',minLength:1,maxLength:80}},additionalProperties:false},
            execute:(data,context) => {
                const key = 'registered:' + JSON.stringify([context.caller,data.entryId]);
                const found = records.get(key); if (found) { restore(found); records.delete(key); render(); }
                return {removed:!!found};
            } });
        const prune = () => {
            if (stopped) return;
            let changed = false;
            for (const [key, record] of records) {
                if (record.registered && !client.inspect(record.owner,record.capabilityId,{contractVersion:record.version}).success) {
                    restore(record); records.delete(key); changed = true;
                }
            }
            if (changed) render();
        };
        const interval = win.setInterval(prune, 1000);
        disposers.push(() => win.clearInterval(interval));
    }
    reconcile();
    return {
        capture: el => capture(el, false), release, reconcile,
        getState: () => structuredClone(prefs),
        destroy() {
            if (stopped) return;
            finishDrag(); stopped = true; capturing = false; observer.disconnect();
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
