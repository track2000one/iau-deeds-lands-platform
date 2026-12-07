import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{
 await page.route('https://*.tile.openstreetmap.org/**',r=>r.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9U1QprIAAAAASUVORK5CYII=','base64')}));
});
test('desktop side panels flank map and collapse without losing filters',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await page.goto('/tests/ui/harness.html?workspace=1');
 const map=page.getByTestId('twin-map'), filters=page.getByTestId('twin-filters'), details=page.getByTestId('twin-details');
 await expect(map).toBeVisible();
 await expect(page.getByText(/إحداثيات خارج نطاق المملكة التقريبي/)).toBeVisible();
 const [m,f,d]=await Promise.all([map.boundingBox(),filters.boundingBox(),details.boundingBox()]);
 expect(f.x).toBeGreaterThan(m.x);expect(d.x).toBeLessThan(m.x);
 const search=page.getByPlaceholder('اسم المبنى، الرقم، الصك، المدينة، الحي');
 await search.fill('T-01');
 await page.getByRole('button',{name:'طي أدوات التحكم'}).click();
 await expect(filters).toBeHidden();
 await expect.poll(async()=>(await map.boundingBox()).width).toBeGreaterThan(m.width+100);
 await page.getByRole('button',{name:'أدوات التحكم',exact:true}).click();
 await expect(search).toHaveValue('T-01');
 await page.getByRole('button',{name:'طي معلومات الموقع'}).click();
 await expect(details).toBeHidden();
 await page.getByRole('button',{name:'ملء الشاشة',exact:true}).click();
 await expect(page.getByRole('button',{name:'إنهاء ملء الشاشة'})).toBeVisible();
 await page.getByRole('button',{name:'إنهاء ملء الشاشة'}).click();
 await expect(page.getByRole('button',{name:'ملء الشاشة',exact:true})).toBeVisible();
});
test('mobile map is first and no horizontal workspace overflow',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/tests/ui/harness.html?workspace=1');
 const map=page.getByTestId('twin-map'),filters=page.getByTestId('twin-filters');
 await expect(map).toBeVisible();
 expect((await map.boundingBox()).y).toBeLessThan((await filters.boundingBox()).y);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(392);
});
