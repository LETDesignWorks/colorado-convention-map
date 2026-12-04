const STORAGE_KEY = 'denver2027-territory-auto-address-visibility-v1';
const clean = value => String(value ?? '').trim().toLowerCase();

// A house can come from an official source and later match an uploaded workset.
// Uploaded evidence wins so hiding the official layer never hides that upload.
export function isUploadedAddress(house) {
  if (!house) return false;
  if (house.bulkImported || house.bulkBatchId) return true;
  if (Array.isArray(house.bulkBatchIds) && house.bulkBatchIds.some(Boolean)) return true;
  const source = clean(house.source);
  const classification = clean(house.classification);
  return /bulk address workset|imported address workset|prepared address list|imported csv|imported geojson|uploaded address/.test(source) ||
    classification === 'imported' || classification === 'imported address workset';
}

export function isAutomaticAddress(house) {
  if (!house || isUploadedAddress(house) || house.manualGap) return false;
  const source = clean(house.source);
  if (/manual|map click|known missing/.test(source)) return false;
  // Older saves have source names but no origin flag. Unknown origins stay
  // visible rather than guessing that the user did not enter them manually.
  return /assessor|\bgis\b|county|parcel|address point|master address|public address|statewide|address composite/.test(source);
}

export function createAddressVisibilityController({ storage, onChange = () => {} } = {}) {
  let hidden = false;
  try { hidden = storage?.getItem(STORAGE_KEY) === 'hidden'; } catch { /* Storage may be unavailable. */ }
  return {
    isHidden: () => hidden,
    isVisible: house => !hidden || Boolean(house?.avoid) || !isAutomaticAddress(house),
    setHidden(value) {
      const next = Boolean(value);
      if (next === hidden) return;
      hidden = next;
      try { storage?.setItem(STORAGE_KEY, hidden ? 'hidden' : 'shown'); } catch { /* Keep this session usable. */ }
      onChange(hidden);
    }
  };
}

function browserStorage() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

let refreshView = () => {};
const visibility = createAddressVisibilityController({
  storage: browserStorage(),
  onChange: hidden => refreshView(hidden)
});

export function isAddressVisible(house) {
  return visibility.isVisible(house);
}

export function addressVisibilityCounts(houses = []) {
  return houses.reduce((counts, house) => {
    if (house?.avoid) counts.avoid += 1;
    else if (isAutomaticAddress(house)) counts.automatic += 1;
    else counts.uploadedOrManual += 1;
    return counts;
  }, { automatic: 0, uploadedOrManual: 0, avoid: 0 });
}

export function initializeAddressVisibility(api, { onChange } = {}) {
  if (typeof document === 'undefined') return null;
  const existing = document.getElementById('addressVisibilityToolbar');
  if (existing) return existing;
  const mapCard = document.querySelector('.map-card');
  if (!mapCard) return null;

  const style = document.createElement('style');
  style.textContent = `
    .address-visibility-toolbar{margin:0 0 10px;padding:12px 14px;border:1px solid #bfd0dd;border-radius:14px;background:#fff;box-shadow:0 3px 12px #18354f0b}
    .address-visibility-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
    .address-visibility-actions .btn{min-height:40px;font-size:12px}
    .address-visibility-actions .btn[aria-pressed="true"]{background:#f1eafa;border-color:#7952c7;color:#4d2e8f}
    .address-visibility-status{margin:8px 0 0;font-size:12px;line-height:1.4;color:#324e66}
    .address-visibility-note{display:block;margin-top:4px;font-size:11px;line-height:1.4;color:#62768a}
    @media(max-width:600px){.address-visibility-actions .btn{flex:1 1 100%}}
    @media print{.address-visibility-toolbar{display:none!important}}
  `;
  document.head.appendChild(style);

  const toolbar = document.createElement('section');
  toolbar.id = 'addressVisibilityToolbar';
  toolbar.className = 'address-visibility-toolbar';
  toolbar.setAttribute('aria-label', 'Address visibility and duplicate scan');
  toolbar.innerHTML = `
    <div class="address-visibility-actions">
      <button id="toggleAutomaticAddressesButton" type="button" class="btn outline" aria-pressed="false" aria-describedby="addressVisibilityNote">Hide automatically loaded addresses</button>
      <button id="scanBoundaryAddressesButton" type="button" class="btn primary">Scan addresses in boundary</button>
    </div>
    <p id="addressVisibilityStatus" class="address-visibility-status" role="status" aria-live="polite"></p>
    <small id="addressVisibilityNote" class="address-visibility-note">Hiding only changes the map and address directory. Manual drawing and automatic grouping use the Addresses to use selection and default to uploaded addresses only. Saved records are kept, and avoid warnings remain available.</small>`;
  mapCard.before(toolbar);

  const toggle = document.getElementById('toggleAutomaticAddressesButton');
  const scan = document.getElementById('scanBoundaryAddressesButton');
  const status = document.getElementById('addressVisibilityStatus');
  function update() {
    const houses = api.getHouses?.() || [];
    const counts = addressVisibilityCounts(houses);
    const hidden = visibility.isHidden();
    toggle.textContent = `${hidden ? 'Show' : 'Hide'} automatically loaded addresses`;
    toggle.setAttribute('aria-pressed', String(hidden));
    scan.disabled = !houses.length;
    scan.title = 'Check every loaded address in the boundary, including hidden automatically loaded addresses.';
    status.textContent = houses.length
      ? `${counts.automatic.toLocaleString()} automatically loaded address${counts.automatic === 1 ? '' : 'es'} ${hidden ? 'hidden' : 'shown'} · ${counts.uploadedOrManual.toLocaleString()} uploaded / manual · ${counts.avoid.toLocaleString()} avoid`
      : hidden
        ? 'Automatically loaded addresses will be hidden. Upload or load addresses to begin.'
        : 'Upload or load addresses to begin.';
  }

  refreshView = hidden => {
    update();
    if (onChange) onChange(hidden);
    else api.render?.();
  };
  toggle.addEventListener('click', () => visibility.setHidden(!visibility.isHidden()));
  scan.addEventListener('click', () => {
    const review = globalThis.__denverDuplicateReview;
    if (typeof review?.scanBoundary !== 'function') {
      api.toast?.('The duplicate scanner is still loading. Try again in a moment.', true);
      return;
    }
    review.scanBoundary();
  });
  window.addEventListener('territory-planner:data', update);
  update();
  return toolbar;
}
