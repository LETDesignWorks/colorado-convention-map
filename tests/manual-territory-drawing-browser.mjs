// Called by the full-bootstrap browser suite, using its isolated Firebase store.
// Exercise actual buttons and Leaflet pointer events; no live data is involved.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

export async function verifyManualTerritoryDrawing({ page, ready, waitRender, readState, setPrompt, output }) {
  const congregation = 'Browser QA Congregation';
  const batchA = 'manual-upload-a', batchB = 'manual-upload-b';
  const tag = batchId => ({ bulkImported: true, bulkBatchId: batchId, bulkBatchIds: [batchId],
    bulkBatchName: batchId, bulkBatchNames: [batchId], source: 'Bulk address workset — Manual QA' });
  const home = (id, number, lat, lng, extra = {}) => ({ id,
    address: `${number} Draw Example St, Example City, CO 80000`, lat, lng,
    included: true, avoid: false, territoryId: null, ...extra });
  const houses = [
    home('manual-a-one', 100, 39.5800, -104.9400, tag(batchA)),
    home('manual-a-two', 102, 39.5803, -104.9399, tag(batchA)),
    home('manual-shared', 104, 39.5806, -104.9395, { ...tag(batchB),
      bulkBatchIds: [batchB, batchA], bulkBatchNames: [batchB, batchA] }),
    home('manual-b-one', 106, 39.5803, -104.9397, { ...tag(batchB), source: 'County GIS address point' }),
    home('manual-outside', 108, 39.5835, -104.9400, tag(batchA)),
    home('manual-gis', 110, 39.5802, -104.9398, { source: 'County assessor' }),
    home('manual-entered', 112, 39.5804, -104.9396, { source: 'Manual missing address', manualGap: true }),
    home('manual-excluded', 114, 39.5805, -104.9394, { ...tag(batchA), included: false }),
    home('manual-upload-avoid', 116, 39.5806, -104.9396, { ...tag(batchA), avoid: true, included: false }),
    home('manual-official-avoid', 118, 39.5807, -104.9395, { source: 'County GIS', avoid: true, included: false })
  ];
  const geometry = { type: 'Polygon', coordinates: [[[-104.942, 39.579], [-104.936, 39.579],
    [-104.936, 39.584], [-104.942, 39.584], [-104.942, 39.579]]] };
  const fixture = { congregation, houses, geometry, territories: [] };
  const ring = [[39.5795, -104.9405], [39.5795, -104.9388], [39.5810, -104.9388], [39.5810, -104.9405]];
  const uploadedIds = ['manual-a-one', 'manual-a-two', 'manual-b-one', 'manual-shared'];
  const worksetIds = ['manual-a-one', 'manual-a-two', 'manual-shared'];
  const allIds = [...uploadedIds, 'manual-entered', 'manual-gis'].sort();
  const members = state => state.territories.flatMap(t => t.houseIds).sort();
  const mainCounter = '#territoryBoundaryLiveValue';

  async function selectContext() {
    await page.locator('#hallSelect').selectOption('qa-meeting');
    await page.locator('#congregationSelect').selectOption(congregation);
    await page.getByRole('button', { name: 'Expand all', exact: true }).click();
  }
  async function seed(data = fixture) {
    await page.evaluate(value => seedAddressControlsTest(value), data);
    await waitRender();
  }
  async function start(selector = '#drawTerritoryButton', name = 'Manual uploaded QA') {
    setPrompt(name);
    await page.locator(selector).click();
    await page.evaluate(() => __denverTerritoryPlannerAPI.getMap().setView([39.58025, -104.93965], 17, { animate: false }));
    await waitRender();
  }
  async function vertex(point) {
    await page.locator('#map').scrollIntoViewIfNeeded();
    const screen = await page.evaluate(value => {
      const map = __denverTerritoryPlannerAPI.getMap(), p = map.latLngToContainerPoint(value);
      const box = map.getContainer().getBoundingClientRect();
      return { x: box.left + p.x, y: box.top + p.y };
    }, point);
    await page.mouse.click(screen.x, screen.y);
    await waitRender();
  }
  async function draw() { for (const point of ring) await vertex(point); }
  async function finish() {
    await vertex(ring[0]);
    await page.waitForFunction(() => __denverTerritoryPlannerAPI.getTerritories().length === 1);
  }
  async function count(selector, expected, label) {
    await page.waitForFunction(({ selector, expected }) => document.querySelector(selector)?.textContent.trim() === expected,
      { selector, expected });
    assert.equal((await page.locator(selector).textContent()).trim(), expected, label);
  }
  function assertPreservedRows(state) {
    assert.equal(state.houses.length, houses.length, 'Manual drawing retains background and excluded records');
    for (const id of ['manual-upload-avoid', 'manual-official-avoid']) {
      assert.equal(state.houses.find(h => h.id === id).avoid, true, 'Both uploaded and automatic avoid warnings survive');
      assert.equal(state.houses.find(h => h.id === id).territoryId, null, 'Avoid warnings never become visitable members');
    }
  }

  await page.evaluate(() => __addressControlsIsolatedStore.reset());
  await page.reload({ waitUntil: 'domcontentloaded' }); await ready(); await selectContext(); await seed();
  assert.equal(await page.locator('#automaticGroupingSource').inputValue(), 'uploaded');
  await start();
  await count(mainCounter, '0 uploaded addresses selected', 'The drawing begins in uploaded-only mode');
  await page.locator('#bulkManual').click();
  assert.equal(await page.locator('#bulkWorksetCount').isHidden(), true, 'A workset drawing cannot overlap an active main drawing');
  assert.equal(await page.locator('.leaflet-mouse-marker').count(), 1);
  await count(mainCounter, '0 uploaded addresses selected', 'Refusing a second drawer preserves the original drawing scope');
  await vertex(ring[0]); await vertex(ring[1]);
  await page.locator('#automaticGroupingSource').selectOption('all');
  await vertex(ring[2]); await vertex(ring[3]);
  await count(mainCounter, '4 uploaded addresses inside', 'Changing the selector does not change the source of an active drawing');
  await page.screenshot({ path: resolve(output, 'manual-uploaded-live-count.png') });
  await finish();
  let state = await readState();
  assert.deepEqual(members(state), uploadedIds, 'New territory membership matches the uploaded-only live count');
  assert.equal(state.territories[0].addressSource, 'uploaded');
  assert.equal(state.houses.find(h => h.id === 'manual-gis').territoryId, null);
  assert.equal(state.houses.find(h => h.id === 'manual-entered').territoryId, null);
  assert.equal(state.houses.find(h => h.id === 'manual-outside').territoryId, null);
  assert.equal(state.houses.find(h => h.id === 'manual-excluded').territoryId, null);
  assertPreservedRows(state);
  const saved = await page.evaluate(() => __denverTerritoryPlannerAPI.meetingSessionManager.save('Manual uploaded QA'));
  assert.ok(saved); assert.deepEqual(members(await readState()), uploadedIds);
  await page.reload({ waitUntil: 'domcontentloaded' }); await ready(); await selectContext();
  await page.waitForFunction(id => addressControlsTestState().planId === id, saved); await waitRender();
  state = await readState(); assert.deepEqual(members(state), uploadedIds); assertPreservedRows(state);
  assert.equal(state.territories[0].addressSource, 'uploaded', 'Reload retains the drawn territory source restriction');
  await page.locator('#automaticGroupingSource').selectOption('all');
  await page.locator('#currentTerritoriesCard [data-territory-boundary]').click();
  await count(mainCounter, '4 uploaded addresses inside', 'Editing follows the saved source even when the current selector is All');
  await page.locator('#saveTerritoryBoundaryEditButton').click(); await waitRender();
  assert.deepEqual(members(await readState()), uploadedIds, 'Saving an edited uploaded territory cannot pull in background homes');

  await seed(); await page.locator('#automaticGroupingSource').selectOption('all');
  await start('#drawTerritoryButton', 'Manual all-address QA'); await draw();
  await count(mainCounter, '6 addresses inside', 'All-address drawing includes automatic and manually entered homes only after opt-in');
  await finish(); state = await readState();
  assert.deepEqual(members(state), allIds); assert.ok(!state.territories[0].addressSource);
  assertPreservedRows(state);

  await seed(); await page.locator('#automaticGroupingSource').selectOption('all');
  await start(); await vertex(ring[0]);
  await page.keyboard.press('Escape'); await waitRender();
  assert.equal(await page.locator('#territoryBoundaryLiveCount').isHidden(), true);
  assert.equal(await page.locator('.leaflet-mouse-marker').count(), 0);
  assert.equal((await readState()).territories.length, 0, 'Cancel discards a partial territory');
  await page.locator('#automaticGroupingSource').selectOption('uploaded'); await start();
  await count(mainCounter, '0 uploaded addresses selected', 'A new drawing does not reuse the canceled all-address scope');
  await vertex(ring[0]);
  await page.locator('#congregationSelect').selectOption('Second QA Congregation'); await waitRender();
  assert.equal(await page.locator('#territoryBoundaryLiveCount').isHidden(), true);
  assert.equal(await page.locator('.leaflet-mouse-marker').count(), 0, 'Changing congregation disposes the unfinished drawing');
  assert.equal((await readState()).territories.length, 0);
  await selectContext();
  await seed({ ...fixture, houses: houses.filter(h => ['manual-gis', 'manual-entered', 'manual-official-avoid'].includes(h.id)) });
  const beforeEmpty = await readState(); await page.locator('#drawTerritoryButton').click(); await waitRender();
  assert.equal(await page.locator('#territoryBoundaryLiveCount').isHidden(), true);
  assert.equal(await page.locator('.leaflet-mouse-marker').count(), 0, 'No uploaded homes never falls back to the other loaded sources');
  assert.deepEqual((await readState()).territories, beforeEmpty.territories);

  // A specific workset keeps its captured list even if another is selected
  // while the shape is being drawn, including rows shared by both lists.
  await page.evaluate(() => __addressControlsIsolatedStore.reset());
  await page.reload({ waitUntil: 'domcontentloaded' }); await ready(); await selectContext(); await seed();
  await page.locator('#bulkBatch').selectOption(batchA);
  await start('#bulkManual', 'Manual workset A QA');
  await count('#bulkWorksetCount', '0 workset addresses inside', 'Every workset drawing starts with a fresh zero count');
  await page.locator('#drawTerritoryButton').click();
  assert.equal(await page.locator('#territoryBoundaryLiveCount').isHidden(), true, 'The main drawer cannot overlap an active workset drawing');
  assert.equal(await page.locator('.leaflet-mouse-marker').count(), 1);
  await count('#bulkWorksetCount', '0 workset addresses inside', 'The workset drawing remains active after refusing a second drawer');
  await vertex(ring[0]); await vertex(ring[1]);
  await page.locator('#bulkBatch').selectOption(batchB);
  await vertex(ring[2]); await vertex(ring[3]);
  await count('#bulkWorksetCount', '3 workset addresses inside', 'A drawing started from workset A continues counting A after selecting B');
  await finish(); state = await readState();
  assert.deepEqual(members(state), worksetIds);
  assert.equal(state.territories[0].bulkBatchId, batchA);
  assert.equal(state.territories[0].addressSource, 'uploaded'); assertPreservedRows(state);
  const worksetSaved = await page.evaluate(() => __denverTerritoryPlannerAPI.meetingSessionManager.save('Manual workset A QA'));
  assert.ok(worksetSaved);
  await page.reload({ waitUntil: 'domcontentloaded' }); await ready(); await selectContext();
  await page.waitForFunction(id => addressControlsTestState().planId === id, worksetSaved); await waitRender();
  state = await readState(); assert.deepEqual(members(state), worksetIds);
  assert.equal(state.territories[0].bulkBatchId, batchA); assertPreservedRows(state);

  return ['uploaded-only manual live count and committed membership', 'manual source selection captured during drawing',
    'manual uploaded scope save reopen and edit', 'manual all-address opt-in', 'manual cancel and congregation switch dispose drawing',
    'manual no-upload guard', 'manual workset selection captured during drawing and saved', 'manual drawing tools exclude overlapping sessions'];
}
