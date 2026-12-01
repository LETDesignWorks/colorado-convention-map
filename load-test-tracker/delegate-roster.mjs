import {congregation, escapeHtml} from './model.mjs';

const collate = new Intl.Collator('en', {sensitivity: 'base', numeric: true});
const surname = person => person.name.trim().split(/\s+/).at(-1);
const byName = (a, b) => collate.compare(surname(a), surname(b)) || collate.compare(a.name, b.name);
const countLabel = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

export function combinedDelegates(plan, pairing) {
  const dayPairs = plan.pairs.filter(p => p.date === pairing.date);
  const hostPairs = dayPairs.filter(p => p.hostId === pairing.hostId);
  const delegateIds = [...new Set(hostPairs.map(p => p.delegateId))];
  return delegateIds.map(id => {
    const shared = dayPairs.some(p => p.delegateId === id && p.hostId !== pairing.hostId);
    const partners = hostPairs.filter(p => p.delegateId === id);
    const assigned = new Set(partners.flatMap(p => Object.values(plan.groups[p.id] || {})
      .flatMap(group => [group.delegate1, group.delegate2]).filter(Boolean)));
    const people = plan.people.filter(person =>
      person.congregationId === id && (!shared || assigned.has(person.id))).sort(byName);
    return {
      name: congregation(plan, id).name, shared,
      delegates: people.filter(person => person.counts),
      accompanying: people.filter(person => !person.counts)
    };
  }).sort((a, b) => collate.compare(a.name, b.name));
}

function nameList(people) {
  return '<ul>' + people.map(p => '<li><span class="roster-check" aria-hidden="true"></span>' +
    escapeHtml(p.name) + '</li>').join('') + '</ul>';
}

export function rosterMarkup(plan, pairing) {
  const groups = combinedDelegates(plan, pairing);
  const counted = groups.reduce((n, g) => n + g.delegates.length, 0);
  const accompanying = groups.reduce((n, g) => n + g.accompanying.length, 0);
  const date = new Intl.DateTimeFormat('en-US', {weekday:'long', month:'long', day:'numeric', year:'numeric', timeZone:'UTC'})
    .format(new Date(pairing.date + 'T12:00:00Z'));
  const sections = groups.map(g => {
    const roster = g.delegates.length ? nameList(g.delegates) : '<p>No delegate names listed.</p>';
    const guests = g.accompanying.length ? '<h4>Accompanying</h4>' + nameList(g.accompanying) : '';
    const splitNote = g.shared ? '<p class="split-note">This congregation works with multiple hosts. Only names assigned to this host’s car groups appear here.</p>' : '';
    return '<section class="roster-group"><h3>' + escapeHtml(g.name) + '</h3><p class="group-count">' +
      countLabel(g.delegates.length, 'delegate') + (g.accompanying.length ? ' · ' + g.accompanying.length + ' accompanying' : '') +
      '</p>' + splitNote + roster + guests + '</section>';
  });
  return '<header><p class="roster-date">' + date + ' · Field service load test</p>' +
    '<h1 id="roster-heading" tabindex="-1">' + escapeHtml(congregation(plan,pairing.hostId).name) + '</h1>' +
    '<h2>Combined delegate list</h2><p class="roster-total">' + countLabel(counted, 'delegate') + ' · ' +
    accompanying + ' accompanying · ' + countLabel(counted + accompanying, 'attendee') +
    '</p></header><div class="roster-groups">' + sections.join('') + '</div>';
}

export function openDelegateRoster(plan, pairId, trigger) {
  const pair = plan.pairs.find(p => p.id === pairId);
  if (!pair) throw Error('This pairing is unavailable.');
  const report = document.createElement('main');
  report.id = 'combined-delegates';
  report.setAttribute('aria-labelledby', 'roster-heading');
  report.innerHTML = '<div class="roster-actions"><button type="button" data-back>Back to tracker</button>' +
    '<button type="button" class="primary" data-print>Print / Save PDF</button></div>' + rosterMarkup(plan, pair);
  const previousTitle = document.title;
  const scrollY = window.scrollY;
  document.title = congregation(plan, pair.hostId).name + ' - Combined delegates - ' + pair.date;
  document.body.append(report);
  document.body.classList.add('show-delegate-roster');
  function close() {
    document.body.classList.remove('show-delegate-roster');
    document.title = previousTitle;
    report.remove();
    document.removeEventListener('keydown', onKey);
    trigger.focus({preventScroll:true});
    window.scrollTo(0, scrollY);
  }
  function onKey(event) { if (event.key === 'Escape') close(); }
  report.querySelector('[data-back]').onclick = close;
  report.querySelector('[data-print]').onclick = () => window.print();
  document.addEventListener('keydown', onKey);
  report.querySelector('h1').focus({preventScroll:true});
  window.scrollTo(0, 0);
}
