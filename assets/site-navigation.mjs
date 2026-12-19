import {mountScenarioPanel} from './scenario-ui.mjs?v=replan-20261130-1';
import './bus-access-status-sync.js?v=suitability-20261115-1';
import {PDF_BUILDER_URL, openPdfBuilderWindow} from './pdf-tools-link.mjs?v=packets-20261107-1';

export const SITE_TABS = [
  ['', 'Full Planning Map'],
  ['assignments/', 'Congregation Assignments'], ['contacts/', 'Congregation Contacts'],
  ['territories/', 'Territories'], ['rail-planner/', 'Rail planner'],
  ['bus-access/', 'Bus Access Review'],
  ['travel-routes/', 'Travel Routes'],
  ['activity-planning/', 'Activity Planning'], ['smpw/', 'SMPW'],
  ['pdf-tools/', 'PDFs & PowerPoint'], ['map-fullscreen.html', 'Full Screen Map'],
  ['access/', 'Sign-in & Access']
];
const base = new URL('../', import.meta.url);
const pathOf = value => new URL(value, location.href).pathname.replace(/index\.html$/, '').replace(/\/$/, '');
// Keep the most common destinations one tap away, including on small screens.
const sections = [
  ['Planning', ['bus-access/', 'activity-planning/', 'smpw/']],
  ['Tools and access', ['pdf-tools/', 'map-fullscreen.html', 'access/']]
];

// Older page headers can still include links that are no longer menu items.
const retired = new Set([
  'operating-plan/', 'activities/', 'load-tests/', 'load-test-tracker/',
  'convention-center/', 'south-dtc-rail/', 'team/'
].map(path => pathOf(new URL(path, base))));
const isRetired = href => retired.has(pathOf(href));

function organizeSections(nav, links) {
  let toggle = nav.querySelector('.sections-toggle');
  let panel = nav.querySelector('.sections-panel');
  if (!toggle) {
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'sections-toggle';
    toggle.setAttribute('aria-controls', 'planningSections');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.textContent = 'More sections';
    panel = document.createElement('div');
    panel.id = 'planningSections';
    panel.className = 'sections-panel';
    panel.hidden = true;
    toggle.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      toggle.setAttribute('aria-expanded', String(!panel.hidden));
    });
    nav.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !panel.hidden) {
        event.stopPropagation();
        toggle.click();
        toggle.focus();
      }
    });
  }
  panel.replaceChildren();
  for (const [title, paths] of sections) {
    const group = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = title;
    group.append(heading);
    for (const path of paths) {
      group.append(links.get(path));
      links.delete(path);
    }
    panel.append(group);
  }
  nav.prepend(...links.values(), toggle, panel);
}

export function mountSiteNavigation() {
  let nav = document.querySelector('.convention-navigation') || document.querySelector('.header-actions, .top-actions, header .navlinks, header .actions, header .site-nav, header nav, body > nav[aria-label]');
  if (!nav) {
    const header = document.querySelector('header');
    nav = document.createElement('nav');
    if (header) {
      for (const child of [...header.children]) if (child.matches('a.btn, button.btn')) nav.append(child);
      header.append(nav);
    } else document.body.prepend(nav);
  }
  if (!nav.classList.contains('convention-navigation')) {
    nav.classList.add('convention-navigation');
    nav.setAttribute('aria-label', 'All planning sections');
  }
  for (const anchor of [...nav.querySelectorAll('a[href]')]) {
    const url = new URL(anchor.href);
    if (isRetired(url)) { anchor.remove(); continue; }
    if (['routes/', 'rush-hour/'].some(path => pathOf(url) === pathOf(new URL(path, base)))) {
      const destination = new URL('travel-routes/', base);
      destination.search = url.search; destination.hash = url.hash;
      anchor.href = destination.href; anchor.textContent = 'Travel Routes';
    }
  }
  const existing = [...nav.querySelectorAll('a[href]')];
  const links = new Map();
  for (const [path, label] of SITE_TABS) {
    const url = new URL(path, base);
    const matches = existing.filter(a => pathOf(a.href) === pathOf(url));
    const link = matches.shift() || document.createElement('a');
    matches.forEach(a => a.remove());
    // Keep contextual links (for example a selected territory meeting place).
    if (!link.hasAttribute('href')) link.href = url.href;
    link.textContent = label;
    link.className = 'convention-tab';
    link.dataset.siteTab = path || 'home';
    const active = pathOf(location.href) === pathOf(url);
    link.classList.toggle('is-current-page', active);
    if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    if (path === 'pdf-tools/' && !link.dataset.pdfNavBound) {
      link.href = PDF_BUILDER_URL;
      link.addEventListener('click', event => {
        if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        try { openPdfBuilderWindow(window); } catch (error) { window.alert(error.message); }
      });
      link.dataset.pdfNavBound = '1';
    }
    links.set(path, link);
  }
  organizeSections(nav, links);
  nav.closest('header')?.classList.add('convention-navigation-header');
  if(!document.body.classList.contains('contact-page') && typeof mountScenarioPanel==='function')mountScenarioPanel();
}
function start() {
  if (!document.querySelector('link[data-planning-navigation]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.dataset.planningNavigation = '';
    css.href = new URL('./site-navigation.css?v=travel-20261218', import.meta.url).href;
    document.head.append(css);
  }
  mountSiteNavigation();
  // Branding adds links synchronously at DOMContentLoaded; reconcile once after it.
  setTimeout(mountSiteNavigation, 0);
  // Reconcile older cached page modules that may add retired navigation later.
  new MutationObserver(() => {
    const nav = document.querySelector('.convention-navigation');
    if (nav && [...nav.querySelectorAll('a[href]')].some(a =>
      isRetired(a.href) || ['routes/', 'rush-hour/'].some(path => pathOf(a.href) === pathOf(new URL(path, base)))
    )) mountSiteNavigation();
  }).observe(document.documentElement, {childList: true, subtree: true});
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true}); else start();
