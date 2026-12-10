import { test, expect } from '@playwright/test';
test.use({launchOptions:{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}});
test('3D synthetic scene renders, picks a building and rotates',async({page})=>{
 await page.goto('/tests/ui/harness.html?orbit=1');
 const canvas=page.locator('canvas');
 await expect(canvas).toBeVisible();
 await expect(page.getByText('جارٍ تجهيز المشهد...')).toHaveCount(0);
 await expect(page.getByRole('alert')).toHaveCount(0);
 const bounds=await canvas.boundingBox();
 expect(bounds.width).toBeGreaterThan(100);
 await canvas.click({position:{x:bounds.width/2,y:bounds.height/2}});
 await expect(page.getByTestId('orbit-selected')).toHaveText('synthetic-building');
 await expect(page.getByTestId('twin-3d-selection-pulse')).toBeVisible();
 const slider=page.getByRole('slider',{name:'دوران الكاميرا'});
 await slider.fill('180');
 await expect(slider).toHaveValue('180');
 await page.getByRole('button',{name:'إعادة ضبط الكاميرا'}).click();
 await expect(slider).toHaveValue('0');
});
test('3D fallback is available when WebGL is unavailable',async({page})=>{
 await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl'?null:original.call(this,type,...args);};});
 await page.goto('/tests/ui/harness.html?orbit=1');
 await expect(page.getByRole('alert')).toContainText('غير مدعوم');
 await page.getByRole('button',{name:'العودة إلى 2D'}).click();
 await expect(page.getByTestId('orbit-fallback')).toHaveText('2D');
});


test('3D wheel zoom requires Ctrl',async({page})=>{
 await page.goto('/tests/ui/harness.html?orbit=1');
 const canvas=page.locator('canvas'),zoom=page.getByRole('slider',{name:'تكبير المشهد'});
 await expect(canvas).toBeVisible();await expect(page.getByText('جارٍ تجهيز المشهد...')).toHaveCount(0);
 await canvas.dispatchEvent('wheel',{deltaY:-120,ctrlKey:false,bubbles:true,cancelable:true});
 await expect(zoom).toHaveValue('1');
 await canvas.dispatchEvent('wheel',{deltaY:-120,ctrlKey:true,bubbles:true,cancelable:true});
 await expect.poll(async()=>Number(await zoom.inputValue())).toBeGreaterThan(1);
});
