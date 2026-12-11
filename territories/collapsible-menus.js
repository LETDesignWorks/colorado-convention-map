const STORAGE_KEY = 'denver2027-territory-menu-state-v1';
let saved = {};
try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch {}
const selector = '.side-panel .card, .map-column > .overview-card, .map-column > .source-card, #bulkAddressCard, #avoidWorkflowCard';
function persist() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch {} }
function setExpanded(card, expanded, remember = true) {
  card.classList.toggle('planner-menu-collapsed', !expanded);
  const toggle = card.querySelector(':scope > .planner-menu-heading .planner-menu-toggle, :scope > h2.planner-menu-heading > .planner-menu-toggle');
  if (toggle) { toggle.setAttribute('aria-expanded', String(expanded)); toggle.querySelector('.planner-menu-state').textContent = expanded ? 'Minimize' : 'Expand'; }
  if (remember) { saved[card.dataset.plannerMenuKey] = expanded; persist(); }
  window.dispatchEvent(new Event('resize'));
}
function enhance() {
  document.querySelectorAll(selector).forEach(card => {
    if (card.dataset.plannerMenuKey || card.matches('.privacy-card, .saved-territory-edit-card')) return;
    const heading = card.querySelector(':scope > .card-heading h2, :scope > h2');
    if (!heading || !heading.textContent.trim()) return;
    const title = heading.textContent.trim();
    const key = card.id || title;
    card.dataset.plannerMenuKey = key;
    card.classList.add('planner-collapsible-menu');
    let root = heading; while (root.parentElement !== card) root = root.parentElement;
    root.classList.add('planner-menu-heading');
    const toggle = document.createElement('button');
    toggle.type = 'button'; toggle.className = 'planner-menu-toggle';
    const label = document.createElement('span'); label.textContent = title;
    const state = document.createElement('span'); state.className = 'planner-menu-state'; state.setAttribute('aria-hidden', 'true');
    toggle.append(label, state); heading.replaceChildren(toggle);
    toggle.addEventListener('click', () => setExpanded(card, card.classList.contains('planner-menu-collapsed')));
    setExpanded(card, typeof saved[key] === 'boolean' ? saved[key] : card.classList.contains('setup-card'), false);
  });
}
const style = document.createElement('style');
style.textContent = `
.planner-menu-controls{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}
.planner-menu-controls button{font-size:14px;min-height:38px}
.planner-menu-toggle{border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;width:100%;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:4px 0;min-height:36px}
.planner-menu-toggle:focus-visible{outline:3px solid #3184be;outline-offset:4px;border-radius:3px}
.planner-menu-state{font:600 14px/1.3 system-ui,sans-serif;color:#165b8c;white-space:nowrap}
.planner-collapsible-menu > .card-heading > div{flex:1;min-width:0}
.planner-collapsible-menu > .planner-menu-heading{width:100%}
.planner-collapsible-menu.planner-menu-collapsed > :not(.planner-menu-heading){display:none!important}
.planner-collapsible-menu.planner-menu-collapsed{padding-top:10px;padding-bottom:10px}
.planner-collapsible-menu.planner-menu-collapsed > .planner-menu-heading{margin-bottom:0}
@media print{.planner-menu-controls,.planner-menu-state{display:none!important}}
`;
document.head.append(style);
const sidebar = document.querySelector('.side-panel');
if (sidebar) {
  const controls = document.createElement('div'); controls.className = 'planner-menu-controls'; controls.setAttribute('aria-label', 'Territory menu display');
  for (const [label, expanded] of [['Minimize all', false], ['Expand all', true]]) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'btn outline'; button.textContent = label;
    button.addEventListener('click', () => document.querySelectorAll('[data-planner-menu-key]').forEach(card => setExpanded(card, expanded)));
    controls.append(button);
  }
  sidebar.prepend(controls);
}
enhance();
let scheduled = false;
new MutationObserver(() => {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => { scheduled = false; enhance();
    const editor = document.getElementById('savedTerritoryEditCard');
    if (editor && !editor.hidden) {
      for (let parent = editor.parentElement; parent; parent = parent.parentElement) {
        if (parent.classList.contains('planner-menu-collapsed')) setExpanded(parent, true, false);
      }
    }
  });
}).observe(document.querySelector('.workspace'), { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });

const shortcuts = document.querySelector('.territory-shortcuts');
const feedback = document.getElementById('toolFeedback');

function revealTool(target) {
  if (!target) {
    delete feedback.dataset.state;
    feedback.setAttribute('role', 'status');
    feedback.textContent = 'This tool is still loading. Try again shortly.';
    return;
  }
  if (!feedback.dataset.state) feedback.textContent = '';
  enhance();
  for (let parent = target; parent; parent = parent.parentElement) {
    if (parent.matches('details')) parent.open = true;
    if (parent.classList.contains('territory-workflow-hidden')) parent.classList.add('planner-quick-target');
    if (parent.classList.contains('planner-menu-collapsed')) setExpanded(parent, true, false);
  }
  const focus = target.matches('details') ? target.querySelector('summary') :
    target.querySelector(':scope > .planner-menu-heading .planner-menu-toggle') || target;
  if (!focus.matches('summary,button')) focus.tabIndex = -1;
  focus.focus({preventScroll:true});
  target.scrollIntoView({block:'start'});
}

function followToolLink() {
  if (!location.hash) return;
  const target = document.getElementById(location.hash.slice(1));
  if (target?.closest('.workspace')) revealTool(target);
}

if (shortcuts) {
  shortcuts.addEventListener('click', event => {
    const button = event.target.closest('[data-tool]');
    if (button) revealTool(document.querySelector(button.dataset.tool));
  });
  document.getElementById('territoryTool').addEventListener('change', event => {
    const selector = event.target.value;
    event.target.value = '';
    if (selector) revealTool(document.querySelector(selector));
  });
  document.addEventListener('click', event => {
    if (event.target.closest('[data-workflow-mode], #territoryWorkflowShowAll')) {
      document.querySelectorAll('.planner-quick-target').forEach(card => card.classList.remove('planner-quick-target'));
    }
    const anchor = event.target.closest('a[href^="#"]');
    if (anchor && anchor.hash === location.hash) followToolLink();
  });
  window.addEventListener('hashchange', followToolLink);
  followToolLink();
  const save = document.getElementById('planSaveMessage');
  new MutationObserver(() => {
    const labels = {working:'Saving…', success:'Last save confirmed', error:'Save needs attention'};
    feedback.dataset.state = save.dataset.state || '';
    feedback.textContent = labels[save.dataset.state] || '';
  }).observe(save, {attributes:true, attributeFilter:['data-state'], childList:true});
}

const findSaved = document.getElementById('findSavedWork');
const savedList = document.getElementById('savedWorkList');
function filterSavedWork() {
  const rows = savedList.querySelectorAll('.saved-work-plan');
  findSaved.parentElement.hidden = !rows.length;
  if (!rows.length) findSaved.value = '';
  const query = findSaved.value.trim().toLowerCase();
  let count = 0;
  for (const group of savedList.querySelectorAll('.saved-work-location')) {
    const hall = group.querySelector('h3').textContent.toLowerCase();
    let any = false;
    for (const row of group.querySelectorAll('.saved-work-plan')) {
      row.hidden = !hall.includes(query) && !row.textContent.toLowerCase().includes(query);
      if (!row.hidden) { any = true; count++; }
    }
    group.hidden = !any;
  }
  document.getElementById('savedWorkMatches').textContent = !query ? '' :
    count ? count + ' of ' + rows.length + ' saved plans shown' : 'No matches. Try a different name or clear the search.';
}
if (findSaved && savedList) {
  findSaved.addEventListener('input', filterSavedWork);
  new MutationObserver(filterSavedWork).observe(savedList, {childList:true});
  filterSavedWork();
}
