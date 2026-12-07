/**
 * Node-only checks run after Vite build on every PR and main push.
 * Uses no credentials, browser sessions, real API calls, or university records.
 */
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { transform } from 'esbuild';

async function read(path) {
  return readFile(new URL(`../${path}`, import.meta.url), 'utf8');
}

const report = await read('src/app/pages/ReportsPage.tsx');
const attachments = await read('src/app/components/AttachmentPreview.tsx');
const registry = await read('src/app/pages/CentralBuildingsRegistryPage.tsx');
const css = await read('src/styles/interactive-cards.css');
const router = await read('src/app/routes.tsx');
const caddy = await read('Caddyfile');

const paginationTs = await read('src/app/utils/reportPreviewPagination.ts');
const compiled = await transform(paginationTs, { loader: 'ts', format: 'esm' });
const pagination = await import(`data:text/javascript;base64,${Buffer.from(compiled.code).toString('base64')}`);
const rows = Array.from({ length: 135 }, (_, id) => ({ id }));
const first = pagination.getVisibleReportRows(rows, pagination.REPORT_PREVIEW_BATCH_SIZE);
assert.equal(first.length, 60, 'First report preview renders only 60 rows');
assert.deepEqual(first[0], rows[0]);
assert.equal(pagination.nextReportPreviewCount(60, 135), 120);
assert.equal(pagination.nextReportPreviewCount(120, 135), 135);
assert.equal(pagination.nextReportPreviewCount(135, 135), 135);
assert.equal(pagination.nextReportPreviewCount(0, 0), 0);
assert.equal(rows.length, 135, 'Preview pagination must not mutate full dataset');
assert.match(report, /getVisibleReportRows\(sortedData, previewRowCount\)/);
assert.match(report, /visiblePreviewRows\.map\(\(item, index\)/);
assert.match(report, /exportToExcel\(sortedData, columns/);
assert.match(report, /exportToPDF\(sortedData, columns/);
assert.match(report, /handlePrint\(\s*sortedData,/);
console.log('✓ Full reports retain every record while the on-screen preview is paged');

assert.match(attachments, /pdfPreviewActive\s*\?\s*\(/);
assert.match(attachments, /setPdfPreviewActive\(false\)/);
assert.match(attachments, /attachments\.slice\(0, visibleCount\)/);
assert.match(attachments, /loading="lazy"/);
assert.match(attachments, /decoding="async"/);
console.log('✓ Attachment previews remain lazy and closeable');

assert.match(registry, /useState<'table' \| 'cards'>\('cards'\)/, 'Registry should open in cards view by default');
assert.match(registry, /setBuildingView\('table'\)/, 'Manual table toggle must remain available');
const operatingStatusOptions = registry.match(/<Field label="الحالة التشغيلية">([\s\S]*?)<\/Field>/)?.[1] || '';
assert.ok(operatingStatusOptions.includes('<option value="not_existing">غير قائم</option>'),
  'The operating status selector must contain "غير قائم"');
assert.ok(operatingStatusOptions.includes('<option value="not_existing">غير قائم</option>\n                <option value="other">أخرى</option>'),
  '"غير قائم" must come immediately before "أخرى"');
assert.match(registry, /adminRegistrationAt/,
  'Only administrator should send edited registration date and time');
assert.match(registry, /type="datetime-local"/,
  'Admin editing form should display a registration date/time field');
assert.match(registry, /readOnly=\{!isAdmin\}/,
  'Standard user must see the timestamp as read-only');
const printReportSource = await read('src/app/utils/centralBuildingPrintReport.ts');
assert.match(printReportSource, /تاريخ ووقت تسجيل المبنى/,
  'The building print/PDF card should display registration date/time');
const centralReportsSource = await read('src/app/components/CentralBuildingsReports.tsx');
assert.match(centralReportsSource, /registrationAt/,
  'Central building Excel/PDF report table should offer registration date/time');

const dateHelperSource = await read('src/app/utils/buildingRegistrationTime.ts');
const dateHelperCompiled = await transform(dateHelperSource, { loader: 'ts', format: 'esm' });
const dateHelper = await import(
  `data:text/javascript;base64,${Buffer.from(dateHelperCompiled.code).toString('base64')}`
);
assert.equal(dateHelper.toRiyadhDateTimeInput('2026-11-18T09:15:00.000Z'), '2026-11-18T12:15');
assert.equal(dateHelper.riyadhDateTimeInputToIso('2026-11-18T12:15'), '2026-11-18T09:15:00.000Z');
assert.equal(dateHelper.riyadhDateTimeInputToIso('2026-02-31T12:15'), null);
assert.equal(dateHelper.riyadhDateTimeInputToIso(''), null);
const registrationRange = dateHelper.getBuildingRegistrationRange('2026-11-18T12:15', '2026-11-18T12:15');
assert.equal(registrationRange.fromMs, Date.parse('2026-11-18T09:15:00.000Z'));
assert.equal(registrationRange.toExclusiveMs, Date.parse('2026-11-18T09:16:00.000Z'));
assert.equal(registrationRange.valid, true);
assert.equal(dateHelper.matchesBuildingRegistrationRange({ registrationAt: '2026-11-18T09:15:59.999Z' }, registrationRange), true);
assert.equal(dateHelper.matchesBuildingRegistrationRange({ registrationAt: '2026-11-18T09:16:00.000Z' }, registrationRange), false);
assert.equal(dateHelper.matchesBuildingRegistrationRange({ registrationAt: '2026-11-18T09:14:59.999Z' }, registrationRange), false);
assert.equal(dateHelper.matchesBuildingRegistrationRange({ createdAt: '2026-11-18T09:15:00Z', registrationAt: null }, registrationRange), true,
  'Legacy rows should fall back to immutable creation time');
assert.equal(dateHelper.matchesBuildingRegistrationRange({}, registrationRange), false);
assert.equal(dateHelper.matchesBuildingRegistrationRange({}, dateHelper.getBuildingRegistrationRange('', '')), true,
  'Without an active date filter, unknown timestamps must not hide historical rows');
assert.equal(dateHelper.getBuildingRegistrationRange('2026-11-18T12:16', '2026-11-18T12:15').valid, false);
assert.equal(dateHelper.getBuildingRegistrationRange('2026-02-31T12:00', '').valid, false);
assert.equal(dateHelper.getBuildingRegistrationRange('', '2026-02-31T12:00').valid, false);
const older = { registrationAt: '2026-11-18T09:15:20.000Z' };
const newer = { registrationAt: '2026-11-18T09:15:40.000Z' };
assert.ok(dateHelper.compareBuildingRegistrationTime(older, newer, 'asc') < 0);
assert.ok(dateHelper.compareBuildingRegistrationTime(older, newer, 'desc') > 0);
assert.ok(dateHelper.compareBuildingRegistrationTime({}, older, 'desc') > 0, 'Missing timestamp is always last');
assert.match(centralReportsSource, /matchesBuildingRegistrationRange\(building, registrationRange\)/);
assert.match(centralReportsSource, /compareBuildingRegistrationTime\(first, second, sort.direction\)/);
assert.match(centralReportsSource, /type="datetime-local" step=\{60\}/);
assert.match(centralReportsSource, /registrationFrom\.replace\('T', ' '\)/);
console.log('✓ Riyadh registration date/time filters, inclusive minute, legacy fallback and chronological sort');
assert.match(registry, /data-deed-linked=\{Boolean\(/);
assert.match(registry, /mosqueApi\.buildingNumberUsage\(number\)/,
  'Live number lookup must use the database, not the displayed cards');
assert.match(registry, /mosqueApi\.buildingNumberUsage\(buildingNumber\)/,
  'Save must verify current database records before changing a building');
assert.match(registry, /item\.deedId === form\.deedId/,
  'A registered number is conflicting only within the selected deed');
assert.match(registry, /السجلات الموجودة بهذا الرقم في قاعدة البيانات/,
  'The form must explain existing registrations and their deeds');
assert.match(registry, /يمكن تكرار رقم المبنى أو اسمه عند اختلاف الصك/,
  'The add/edit form must explain that building numbers may repeat across deeds');
assert.match(registry, /disabled=\{saving \|\| Boolean\(selectedDeedConflict\)\}/,
  'Cannot submit a building number already registered under selected deed');
assert.match(registry, /تنبيه مهم: المسافات وتغيير شكل الأحرف لا تجعل رقم المبنى مختلفًا/,
  'Form must strongly warn about formatting-based duplicates');
assert.match(registry, /role=\{selectedDeedConflict \? 'alert' : 'status'\}/,
  'The duplicate warning must be announced accessibly');

const numberUtility = await read('src/app/utils/normalizeBuildingNumber.ts');
const numberCompiled = await transform(numberUtility, { loader: 'ts', format: 'esm' });
const { normalizeBuildingNumber } = await import(
  `data:text/javascript;base64,${Buffer.from(numberCompiled.code).toString('base64')}`
);
for (const example of ['A70', 'a70', 'A 70', 'a  70', 'A٧٠', 'Ａ７０', ' A  70 ']) {
  assert.equal(normalizeBuildingNumber(example), 'A70',
    `Alternate formatting must not generate a new identifier: ${example}`);
}
assert.equal(normalizeBuildingNumber('A-70'), 'A-70',
  'Meaningful punctuation is not silently removed');
assert.match(css, /article\.iau-interactive-card\.iau-card--building::before/);
assert.match(css, /\[data-deed-linked="false"\]/);
console.log('✓ Building cards keep visible linked/unlinked accents');

assert.match(caddy, /Cache-Control "no-store, max-age=0, must-revalidate"/);
assert.match(caddy, /Cache-Control "public, max-age=31536000, immutable"/);
assert.doesNotMatch(router, /tests\/ui\/harness/);
console.log('✓ Release caching is explicit; test fixtures are not in app routes');

const release = JSON.parse(await read('dist/build-info.json'));
assert.match(release.id, /^build-\d{14,}$/);
assert.ok(Number.isFinite(Date.parse(release.builtAt)), 'Release timestamp must be parseable');
assert.equal(typeof release.commit, 'string');
const html = await read('dist/index.html');
const scriptPath = html.match(/(?:\.\/|\/)assets\/[^" ]+\.js/);
assert.ok(scriptPath, 'Build must reference a fingerprinted JS entrypoint');
const filenames = await readdir(new URL('../dist/assets/', import.meta.url));
assert.ok(filenames.some((name) => /\.css$/.test(name)), 'Build must include CSS');
const bundles = await Promise.all(
  filenames.filter((name) => name.endsWith('.js')).map((name) => read(`dist/assets/${name}`)),
);
assert.ok(bundles.some((source) => source.includes(release.id)), 'Bundle and public build manifest must embed same release id');
console.log(`✓ Release manifest matches bundled application (${release.id})`);
console.log('All UI and report build contracts passed.');


const twinLinksSource=await read('src/app/utils/digitalTwinLinks.ts');
const twinLinksCompiled=await transform(twinLinksSource,{loader:'ts',format:'esm'});
const twinLinks=await import('data:text/javascript;base64,'+Buffer.from(twinLinksCompiled.code).toString('base64'));
const twinFixtures=[{id:'1',buildingId:'real-1',buildingNumber:'A8'},{id:'2',buildingId:'real-2',buildingNumber:'A8'},{id:'3',buildingId:'',buildingNumber:'A8'}];
assert.deepEqual(twinLinks.selectExplicitTwinLinks(twinFixtures,'real-1',r=>r.buildingId).map(r=>r.id),['1']);
assert.deepEqual(twinLinks.selectExplicitTwinLinks(twinFixtures,'',r=>r.buildingId),[]);
assert.equal(twinLinks.twinDataState(false,{status:'fulfilled'}),'restricted');
assert.equal(twinLinks.twinDataState(true,{status:'rejected'}),'error');
assert.equal(twinLinks.twinDataState(true,{status:'fulfilled'},true),'partial');
assert.equal(twinLinks.twinDataState(true,{status:'fulfilled'}),'ready');
const twinPanel=await read('src/app/components/DigitalTwinPropertyInfo.tsx');
assert.ok(twinPanel.includes('mosqueApi.buildingPhotoBlob(building.id,photo.id)'));
assert.ok(twinPanel.includes('mosqueApi.buildingDocumentBlob(building.id,id)'));
assert.ok(twinPanel.includes('selectExplicitTwinLinks(linked.assets,building.id,getAssetCentralBuildingId)'));
assert.ok(twinPanel.includes("can('deeds')"));
console.log('✓ Digital Twin explicit link identity, unavailable/partial states, and authenticated media contracts');


const campusSource=await read('src/app/utils/digitalTwinCampus.ts');
const campusCompiled=await transform(campusSource,{loader:'ts',format:'esm'});
const campusUrl='data:text/javascript;base64,'+Buffer.from(campusCompiled.code).toString('base64');
const campusUtil=await import(campusUrl);
const intelligenceSource=(await read('src/app/utils/digitalTwinIntelligence.ts')).replace("'./digitalTwinCampus'",JSON.stringify(campusUrl));
const intelligenceCompiled=await transform(intelligenceSource,{loader:'ts',format:'esm'});
const intelligence=await import('data:text/javascript;base64,'+Buffer.from(intelligenceCompiled.code).toString('base64'));
const buildingFixture={id:'b1',buildingNumber:'A19',name:'كلية الأسنان',city:'الدمام',district:'الصفا',campusLocation:'الحرم الغربي',deedId:'d1',deed:{deedNumber:'123'},operationalStatus:'maintenance'};
assert.equal(intelligence.normalizeTwinText('أَ١٩'),'ا19');
assert.equal(intelligence.matchesTwinBuilding(buildingFixture,'a١٩ الاسنان','',intelligence.emptyTwinFilters,null),true);
assert.equal(intelligence.matchesTwinBuilding(buildingFixture,'','',{...intelligence.emptyTwinFilters,city:'الخبر'},null),false);
assert.equal(intelligence.matchesTwinBuilding(buildingFixture,'','',{...intelligence.emptyTwinFilters,deed:'id:d2'},null),false);
assert.equal(intelligence.matchesTwinBuilding(buildingFixture,'','',{...intelligence.emptyTwinFilters,coverage:'unlinked'},new Set(['b1'])),false);
assert.equal(intelligence.isWestCampus('الحرم الجامعي الغربي'),true);
assert.equal(intelligence.isWestCampus('الراكة الشمالية'),false);
assert.deepEqual(intelligence.twinCoverage([buildingFixture,{id:'b2'}],[{buildingId:'b1',geometry:{type:'Point'}},{buildingId:'b1',geometry:{type:'Polygon'}},{buildingId:'other',geometry:{type:'Polygon'}}]),{total:2,linked:1,polygons:1,unlinked:1});
assert.equal(intelligence.buildingTone(buildingFixture,'status'),'#f59e0b');
console.log('✓ GIS Arabic search, scoped identity, operational colors and non-duplicated coverage');


const projectionSource=await read('src/app/utils/digitalTwinProjection.ts');
const projectionCompiled=await transform(projectionSource,{loader:'ts',format:'esm'});
const projection=await import('data:text/javascript;base64,'+Buffer.from(projectionCompiled.code).toString('base64'));
assert.deepEqual(projection.displayHeight(null),{depth:22,source:'symbolic'});
assert.deepEqual(projection.displayHeight(3),{depth:30,source:'floors'});
assert.equal(projection.displayHeight(3,true).depth,0);
assert.equal(projection.displayHeight(100).depth,70);
assert.equal(projection.planProjection(90).degrees,55);
assert.equal(projection.planProjection(0).degrees,15);
const rectangle=[[0,0],[1,0],[1,1],[0,1],[0,0]];
const rings=projection.simplePlanRings('Polygon',[rectangle]);
assert.equal(rings.length,1);
assert.deepEqual(rings[0],[[0,0],[1600,0],[1600,914],[0,914]]);
assert.equal(projection.frontWalls(rings[0],30).length,1);
assert.equal(projection.frontWalls([...rings[0]].reverse(),30).length,1);
assert.equal(projection.simplePlanRings('Point',[0.5,0.5]).length,0);
assert.equal(projection.simplePlanRings('Polygon',[rectangle,rectangle]).length,0);
assert.equal(projection.simplePlanRings('Polygon',[[[0,0],[1,0],[1,1],[0,1]]]).length,0);
assert.equal(projection.simplePlanRings('MultiPolygon',[[rectangle],[rectangle]]).length,2);
const planCanvas=await read('src/app/components/DigitalTwinPlanCanvas.tsx');
assert.ok(planCanvas.includes("const relief=view==='relief'&&!editing"));
assert.ok(planCanvas.includes("if(editing)setView('2d')"));
console.log('✓ 2.5D projection, symbolic heights, footprint preservation and 2D editing guard');


const integrationPanel=await read('src/app/components/DigitalTwinIntegrationPanel.tsx');
assert.ok(integrationPanel.includes("v.propertyId===id&&v.kind===kind"));
assert.ok(integrationPanel.includes("scope==='direct'"));
assert.ok(integrationPanel.includes("section.state==='ready'||section.state==='partial'"));
assert.ok(integrationPanel.includes("اشتراك السجلات في الصك لا يثبت"));
const twinWorkspace=await read('src/app/components/DigitalTwinWorkspace.tsx');
assert.ok(twinWorkspace.includes("b.id===focusBuildingId"));
assert.ok(twinWorkspace.includes("deed:focusDeedId?'id:'+focusDeedId:''"));
for(const file of ['ViewAssetPage','AccountingTransformationViewPage','ViewSiteInspectionPage','ViewDeedPage']){
 const source=await read('src/app/pages/'+file+'.tsx');
 assert.ok(source.includes("hasPermission('central_buildings','canView')"));
 assert.ok(source.includes('/buildings/registry?twin'));
}
console.log('✓ GIS enterprise integration scope, explicit identity and reverse record navigation');

assert.equal(campusUtil.campusKey('الحرم الجامعي الغربي'),'west');
assert.equal(campusUtil.campusKey('الحرم الجامعي الشرقي'),'east');
assert.equal(campusUtil.sameCampus('الراكة الشمالية','الحرم الغربي'),false);
assert.equal(campusUtil.campusOptions(['الحرم الغربي','الغربي','نطاق إضافي']).length,6);
assert.equal(intelligence.matchesTwinBuilding(buildingFixture,'','west',intelligence.emptyTwinFilters,null),true);
assert.equal(intelligence.matchesTwinBuilding(buildingFixture,'','east',intelligence.emptyTwinFilters,null),false);
assert.deepEqual(campusUtil.planViewSize(2000,1000),{width:1600,height:800});
assert.deepEqual(campusUtil.planViewSize(1000,2000),{width:800,height:1600});
assert.equal(campusUtil.planViewSize(null,1000),null);
assert.deepEqual(projection.simplePlanRings('Polygon',[rectangle],{width:800,height:1600})[0],[[0,0],[800,0],[800,1600],[0,1600]]);
console.log('✓ multi-campus scope isolation and landscape/portrait aspect preservation');


const orbitSource=await read('src/app/utils/digitalTwin3D.ts');
const orbitCompiled=await transform(orbitSource,{loader:'ts',format:'esm'});
const orbitUtil=await import('data:text/javascript;base64,'+Buffer.from(orbitCompiled.code).toString('base64'));
const concave=[[0,0],[3,0],[3,1],[1,1],[1,3],[0,3]];
const indices=orbitUtil.triangulate(concave);
assert.equal(indices.length,12);
const triArea=(a,b,c)=>Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2;
assert.equal(indices.reduce((s,i,k)=>k%3===0?s+triArea(concave[i],concave[indices[k+1]],concave[indices[k+2]]):s,0),5);
assert.equal(orbitUtil.triangulate([...concave].reverse()).length,12);
assert.equal(orbitUtil.meshFootprint(concave,2).walls.length,6);
assert.equal(orbitUtil.meshFootprint(concave,0).walls.length,0);
assert.deepEqual(orbitUtil.triangulate([[0,0],[1,0],[2,0]]),[]);
assert.equal(orbitUtil.orbitAngle(-10),350);
assert.deepEqual([...orbitUtil.cameraMatrix(0,55,1,1,.78)],[...orbitUtil.cameraMatrix(360,55,1,1,.78)]);
assert.notDeepEqual([...orbitUtil.cameraMatrix(0,55,1,1,.78)],[...orbitUtil.cameraMatrix(180,55,1,1,.78)]);
for(const id of [0,1,255,256,500])assert.equal(orbitUtil.decodePick(orbitUtil.pickColor(id).map(v=>Math.round(v*255))),id);
assert.ok(planCanvas.includes("const orbit=view==='3d'&&!editing"));
const orbitCanvas=await read('src/app/components/DigitalTwinOrbit.tsx');
assert.ok(orbitCanvas.includes('gl.enable(gl.DEPTH_TEST)'));
assert.ok(orbitCanvas.includes('gl.readPixels'));
assert.ok(orbitCanvas.includes('gl.deleteTexture'));
console.log('✓ 3D concave triangulation, orbit camera, picking and resource cleanup contracts');


const temporalSource=await read('src/app/utils/digitalTwinTemporal.ts');
const temporalCompiled=await transform(temporalSource,{loader:'ts',format:'esm'});
const temporal=await import('data:text/javascript;base64,'+Buffer.from(temporalCompiled.code).toString('base64'));
assert.equal(temporal.recordedBy('2026-12-05T20:59:59.999Z','2026-12-05'),true);
assert.equal(temporal.recordedBy('2026-12-05T21:00:00Z','2026-12-05'),false);
assert.equal(temporal.recordedBy(null,'2026-12-05'),false);
assert.equal(temporal.recordedBy(null,''),true);
assert.equal(temporal.financialDisplay(null),'غير متوفر');
assert.equal(temporal.financialDisplay('0'),'0');
assert.equal(temporal.financialDisplay('1234567890123456.1234'),'1,234,567,890,123,456.1234');
const temporalPanel=await read('src/app/components/DigitalTwinTemporalFinance.tsx');
assert.ok(temporalPanel.includes('v.propertyId===id&&v.kind===kind'));
assert.ok(temporalPanel.includes('لا يعيد بناء الشكل'));
assert.ok(temporalPanel.includes('العملات معروضة منفصلة'));
console.log('✓ 4D Riyadh date cutoff, 5D precision and data provenance contracts');

const readinessPanel=await read('src/app/components/DigitalTwinReadiness.tsx');
assert.ok(readinessPanel.includes("'/api/digital-twin/readiness'"));
assert.ok(readinessPanel.includes('data.storage.assetFinancialColumns===5'));
assert.ok(readinessPanel.includes('لا توجد مخططات مسجلة'));
assert.ok(readinessPanel.includes('آلية النشر غير مفعلة'));
const readinessWorkspace=await read('src/app/components/DigitalTwinWorkspace.tsx');
assert.ok(readinessWorkspace.includes('{canManage&&<DigitalTwinReadiness/>}'));
console.log('✓ GIS readiness diagnostic is administrator-gated and reports missing storage and publication limits');

const phase14Css=await read('src/app/components/DigitalTwinWorkspace.css');
assert.ok(phase14Css.includes('@container (min-width: 1050px)'));
assert.ok(phase14Css.includes('grid-column:2; grid-row:1'));
assert.ok(readinessWorkspace.includes('new ResizeObserver'));
assert.ok(readinessWorkspace.includes('setFiltersOpen'));
assert.ok(readinessWorkspace.includes('setDetailsOpen'));
assert.ok(readinessWorkspace.includes('كل الإحداثيات'));
assert.ok(readinessWorkspace.includes('setFitAll(true)'));
console.log('✓ map-first RTL workspace, adaptive width and reversible coordinate focus');
