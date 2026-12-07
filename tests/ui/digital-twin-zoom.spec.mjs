import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{
 await page.route('https://*.tile.openstreetmap.org/**',r=>r.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9U1QprIAAAAASUVORK5CYII=','base64')}));
});
test('geographic wheel requires Ctrl, and zoom buttons remain available',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/tests/ui/harness.html?workspace=1');
 const map=page.locator('.leaflet-container');
 await expect(map).toBeVisible();
 const readTiles=()=>map.locator('.leaflet-tile').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('src')).filter(Boolean).join('|'));
 const before=await readTiles();
 await map.dispatchEvent('wheel',{deltaY:120,ctrlKey:false,bubbles:true,cancelable:true});
 await expect(page.getByText('اضغط Ctrl مع عجلة الفأرة لتكبير الخريطة')).toBeVisible();
 expect(await readTiles()).toBe(before);
 await map.dispatchEvent('wheel',{deltaY:120,ctrlKey:true,bubbles:true,cancelable:true,clientX:600,clientY:400});
 await expect.poll(readTiles).not.toBe(before);
 await expect(map.locator('.leaflet-control-zoom-in')).toBeVisible();
});
test('2D image Ctrl-wheel, ordinary wheel and zoom buttons',async({page})=>{
 await page.goto('/tests/ui/harness.html?plan=1');
 const surface=page.getByTestId('twin-plan-viewport');
 await expect(surface).toBeVisible();
 const svg=surface.locator('svg').first();
 await expect(svg).toHaveCSS('width',await svg.evaluate(el=>getComputedStyle(el).width));
 const width=async()=>(await svg.boundingBox()).width;
 const before=await width();
 await surface.dispatchEvent('wheel',{deltaY:-120,ctrlKey:false,bubbles:true,cancelable:true});
 await expect(page.getByText('اضغط Ctrl مع عجلة الفأرة لتكبير المخطط')).toBeVisible();
 expect(await width()).toBe(before);
 await surface.dispatchEvent('wheel',{deltaY:-120,ctrlKey:true,bubbles:true,cancelable:true,clientX:300,clientY:220});
 await expect.poll(width).toBeGreaterThan(before);
 await page.getByRole('button',{name:'إعادة ضبط العرض'}).click();
 await expect.poll(width).toBe(before);
 await page.getByRole('button',{name:'تكبير المخطط',exact:true}).click();
 await expect.poll(width).toBeGreaterThan(before);
});
test('image two-finger pinch changes plan zoom without selecting a location',async({page})=>{
 await page.goto('/tests/ui/harness.html?plan=1');
 const surface=page.getByTestId('twin-plan-viewport');await expect(surface).toBeVisible();
 const svg=surface.locator('svg').first();
 const before=(await svg.boundingBox()).width;
 await surface.evaluate(el=>{
   const t=(identifier,clientX)=>new Touch({identifier,target:el,clientX,clientY:170});
   const a=[t(1,100),t(2,200)],b=[t(1,70),t(2,230)];
   el.dispatchEvent(new TouchEvent('touchstart',{touches:a,targetTouches:a,changedTouches:a,bubbles:true,cancelable:true}));
   el.dispatchEvent(new TouchEvent('touchmove',{touches:b,targetTouches:b,changedTouches:b,bubbles:true,cancelable:true}));
   el.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:b,bubbles:true,cancelable:true}));
   el.querySelector('svg').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
 });
 await expect.poll(async()=>(await svg.boundingBox()).width).toBeGreaterThan(before);
 await expect(page.getByTestId('plan-clicks')).toHaveText('0');
});
