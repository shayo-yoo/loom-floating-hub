import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createHub } from './index.js';
const rt = await import(pathToFileURL(process.env.LOOM_CORE_MODULE));
const dom = new JSDOM('<body></body>', {pretendToBeVisual:true});
const id = 'hub-integration', a='entry-owner-a', b='entry-owner-b';
let hub, calls=0;
try {
    rt.loadExtension({id,name:id,activate(){ hub=createHub({id,document:dom.window.document,window:dom.window,loom:rt}); },deactivate(){hub.destroy();}});
    rt.activateExtension(id);
    for (const owner of [a,b]) {
        rt.loadExtension({id:owner,name:owner,activate(){rt.registerCapability(owner,{id:'open',name:'open',input:{type:'null'},execute(){calls++;return null;}});}});
        rt.activateExtension(owner);
    }
    const client=rt.createCapabilityClient(a), other=rt.createCapabilityClient(b);
    const data={entryId:'main',name:'工具 A',shortLabel:'A',capabilityId:'open'};
    assert.equal((await client.call(id,'launchers.register',data)).success,true);
    assert.equal((await other.call(id,'launchers.register',{...data,name:'工具 B',shortLabel:'B'})).success,true);
    assert.equal(dom.window.document.querySelectorAll('.hub-row').length,2);
    assert.equal((await client.call(id,'launchers.register',{...data,shortLabel:'新版'})).success,true);
    assert.equal(dom.window.document.querySelectorAll('.hub-row').length,2);
    assert.equal((await client.call(id,'launchers.register',{...data,entryId:'invalid',capabilityId:'absent'})).success,false);
    dom.window.document.querySelector('[title="工具 A"]').click();
    await new Promise(resolve=>setTimeout(resolve,20));
    assert.equal(calls,1);
    assert.equal((await other.call(id,'launchers.unregister',{entryId:'main'})).data.removed,true);
    assert.equal(dom.window.document.querySelectorAll('.hub-row').length,1,'B cannot remove A');
    rt.deactivateExtension(a);
    await new Promise(resolve=>setTimeout(resolve,1100));
    assert.equal(dom.window.document.querySelectorAll('.hub-row').length,0);
    rt.deactivateExtension(id);
    assert.equal(dom.window.document.querySelector('[data-floating-hub]'),null);
    rt.activateExtension(id);
    rt.activateExtension(a);
    const fresh=rt.createCapabilityClient(a);
    assert.equal((await fresh.call(id,'launchers.register',data)).success,true);
    assert.equal(dom.window.document.querySelectorAll('.hub-row').length,1);
    console.log('Actual Loom Core integration passed: registration, update, owner isolation, action, invalid target, deactivation, reactivation.');
} finally {
    for (const owner of [id,a,b]) rt.unloadExtension(owner);
    dom.window.close();
}
