import http from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=await import(pathToFileURL(process.env.LOOM_PLAYWRIGHT_MODULE));
const source=await readFile(new URL('./index.js',import.meta.url));
const server=http.createServer((req,res)=>{
 if(req.url==='/index.js'){res.setHeader('Content-Type','application/javascript');res.end(source);return;}
 res.setHeader('Content-Type','text/html; charset=utf-8');
 res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{background:#17171b;color:#eee;font:16px sans-serif}#send_form{position:fixed;bottom:16px;left:10%;display:flex}</style><body><div id="send_form"><textarea placeholder="Chat"></textarea></div><script type="module">
 import {createHub} from '/index.js';
 window.activations=0;
 for(let i=0;i<14;i++){const el=document.createElement('button');el.dataset.loomLauncher='tool-'+i;el.title='Tool '+i;el.textContent='T'+i;el.style.cssText='position:fixed;width:48px;height:44px';el.onclick=()=>window.activations++;document.body.append(el);}
 window.hub=createHub({loom:{getState(){},setState(){}}});
 window.ready=true;
 </script>`);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try {
 const page=await browser.newPage({viewport:{width:1000,height:700}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
 await page.locator('.hub-edge').click();
 let geometry=await page.evaluate(()=>{const p=document.querySelector('.hub-panel').getBoundingClientRect(),e=document.querySelector('.hub-edge').getBoundingClientRect();return {height:p.height,edge:e.height,top:p.top,edgeTop:e.top,right:p.right,edgeLeft:e.left}});
 assert.equal(geometry.height,geometry.edge);assert.equal(geometry.top,geometry.edgeTop);assert.equal(geometry.right,geometry.edgeLeft);
 const rows=page.locator('.hub-row');
 const first=await rows.nth(0).boundingBox(),second=await rows.nth(1).boundingBox();
 await page.mouse.move(first.x+first.width/2,first.y+20);await page.mouse.down();await page.waitForTimeout(500);await page.mouse.move(second.x+second.width/2,second.y+20);await page.mouse.up();
 assert.equal(await page.evaluate(()=>window.hub.getState().items[1].value),'tool-0');
 assert.equal(await page.evaluate(()=>window.activations),0);
 await page.waitForTimeout(550);
 await page.getByRole('button',{name:'管理收纳'}).click();assert.equal(await page.locator('.hub-settings').isVisible(),true);
 await page.getByRole('button',{name:'关闭管理'}).click();
 await page.setViewportSize({width:360,height:640});
 await page.waitForTimeout(100);
 geometry=await page.evaluate(()=>{const p=document.querySelector('.hub-panel').getBoundingClientRect();const l=document.querySelector('.hub-list');return {left:p.left,right:p.right,height:p.height,scroll:l.scrollWidth>l.clientWidth};});
 assert.ok(geometry.left>=0 && geometry.right<=360);assert.equal(geometry.height,58);assert.equal(geometry.scroll,true);
 await mkdir(new URL('./docs/evidence/',import.meta.url),{recursive:true});
 await page.screenshot({path:new URL('./docs/evidence/toolbar-360.png',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')});
 await page.locator('.hub-slot button').first().click();assert.equal(await page.evaluate(()=>window.activations),1);assert.equal(await page.locator('.hub-panel').isVisible(),false);
 assert.deepEqual(errors,[]);
 console.log('Edge passed: matching toolbar/handle geometry, long-press reorder, no accidental activation, management, 360px overflow, activation/collapse; screenshot docs/evidence/toolbar-360.png');
} finally {await browser.close();server.close();}
