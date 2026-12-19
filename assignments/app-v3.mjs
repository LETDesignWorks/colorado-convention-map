import {simpleScheduleSheet} from './simple-schedule.mjs?v=volunteers-1218c';
import {suggestions,backupMarkup} from './meeting-spots.mjs?v=volunteers-1218c';
import {locationUse,useTag,renderUse} from './location-use.mjs?v=rail-label-1217b';
import {mountPublisherPlanning} from './publisher-ui.mjs?v=backup-20261210';
import {publisherLabel,roleLabel} from './publisher-planning.mjs';
import {mountTravelAreas} from './travel-areas-ui.mjs?v=replan-20261130-1';
import {mountParticipation} from './participation-ui.mjs?v=replan-20261130-1';
import {PARTICIPATION_TYPE,participationId,participationPayload,assignmentResetRecords} from './participation-model.mjs';
import {registerScenarioContext} from '../assets/scenario-context.mjs';
import {mountNearbyParking} from './parking-ui.mjs?v=station-parking-20261129-1';
import {meetingPanel} from './meeting-days.mjs?v=volunteers-1218c';
import {mountRoster} from './roster-ui.mjs?v=volunteers-1218c';
import {initHostingPlanner} from './hosting-app.mjs?v=volunteers-1218c';
import {railDefaults} from './rail-picks.mjs?v=field-service-1217c';
let railPicks=railDefaults;
function updateRailPicks(next){
  if(JSON.stringify(next)===JSON.stringify(railPicks))return;
  railPicks=next;
  updateRailPrintButtons();
  if(map)map.recommendedStops=railPicks;
  syncMarkers();
  if(map?.railOnly){
    renderMeetingPointList();
    const pins=locations.filter(p=>railPicks.some(s=>s.id===p.id));
    if(pins.length)map.fitBounds(pins.map(p=>[p.lat,p.lng]),{padding:[36,36],maxZoom:14,animate:false});
  }
}
function focusRail(){
  if(!map)return;
  map.railOnly=true;
  document.getElementById('restoreMap').hidden=false;
  document.getElementById('zoomRailPicks').setAttribute('aria-pressed','true');
  document.getElementById('showRailMeetingPoints').checked=true;
  document.getElementById('meetingPointSearch').value='';
  exitSelection();
  const pts=locations.filter(p=>railPicks.some(r=>r.id===p.id));
  if(pts.length)map.fitBounds(pts.map(p=>[p.lat,p.lng]),{padding:[36,36],maxZoom:14,animate:false});
  document.getElementById('map').scrollIntoView({behavior:'smooth',block:'center'});
}
import {isApprovedMeeting,dateLabel,hostingReport,hostingSheets} from './hosting-model.mjs?v=volunteers-1218c';
import {showPair,mapCounts,mapSchedule,volunteerBadge} from './meeting-focus.mjs?v=volunteers-1218c';
import {assignmentCheck,isVolunteer,volunteerName,volunteerRole} from './volunteer-only.mjs?v=volunteers-1218c';
import {openPrintPreview} from './meeting-print.mjs?v=volunteers-1218c';
import {printSchedule} from './rail-ui.mjs?v=volunteers-1218c';
import {workbookBytes} from './excel-export.mjs?v=field-service-1217c';
import {mountMeetingListToggle,mountMeetingRailFilter} from './meeting-list-toggle.mjs?v=display-controls-20261122-1';
import {SERVICE_DAYS,SERVICE_DAYS_TYPE,readServiceDays,serviceDaysId,serviceDaysPayload,serviceDaysLabel} from './service-days-model.mjs';
import {createServiceDaysEditor} from './service-days-ui.mjs';
import {withMeetingStatus,tagMeetingIcon} from '../assets/meeting-suitability-model.mjs';
import {loadRail} from '../assets/rail-network.mjs';
import {railMeetingPoints} from '../assets/rail-meeting-points.mjs';
import {createTravelRegister} from '../assets/travel-register-ui.mjs?v=visual-20261115-1';
import {catalog as travelCatalog,CENTERS} from '../assets/planning-common.mjs?v=suitability-20261115-1';
import {addLandmarkReferences} from '../assets/landmark-markers.mjs?v=landmark-size-20261115-1';
import {canEdit, canView, isOwner, observeSiteAccess} from '../assets/site-access.mjs?v=access-20261114-1';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js';
import {
  getAuth, setPersistence, browserLocalPersistence, signInWithEmailAndPassword,
  signOut, onAuthStateChanged, sendPasswordResetEmail
} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-auth.js';
import {
  getFirestore, getDocsFromServer, getDocFromServer, collection, doc, onSnapshot, query, where, writeBatch, serverTimestamp, runTransaction
} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
import { HALLS, DTC_BOUNDARY, DTC } from '../bus-access/data.js?v=foxfield-congregations-20261111-1';
import { CONGREGATIONS as roster, CONGREGATION_SOURCE } from './congregations-data.mjs?v=roster-20261217a';
import { effectiveLanguage, languageOptions, languageType } from './congregation-language.mjs?v=20261217a';
import { HOME_POINTS } from './home-points.mjs?v=homes-20261113-1';
import {homeFor, addressKey, validPoint, distanceMiles, rankCongregations, suggestionsFor, groupHomes, addressPayload, findAddress} from './location-model.mjs?v=daily-hosting-20261120-1';
import {initCongregationLocations,focusMapPoint} from './location-ui.mjs?v=volunteers-1218c';

import {createDriveTimes,prepareAssignmentDrives} from './drive-times.mjs?v=travel-override-20261115-1';
import {downloadAssignmentWorkbook} from './excel-export.mjs?v=field-service-1217c';
import {centerRoutes,withBand} from './center-drives.mjs';
import {buildAssignmentReport} from './report-model.mjs?v=publisher-20261210';
import {createAssignmentReport} from './report-ui.mjs?v=reports-20261115-1';
import {printAssignmentReport} from './report-pdf.mjs?v=volunteers-1218c';

const firebaseConfig = {
  apiKey: 'AIzaSyCylmVdVwc6tnvF3Tq9M_GE_V8KKGkABog',
  authDomain: 'convention-fs.firebaseapp.com',
  projectId: 'convention-fs',
  storageBucket: 'convention-fs.firebasestorage.app',
  messagingSenderId: '29365992209',
  appId: '1:29365992209:web:0bd35e723688b37d776ab0',
  measurementId: 'G-054BLBBE0F'
};

const ADMIN_EMAIL = 'michaeltarin@hotmail.com';
const BASE_LOCATIONS = HALLS.map(hall => ({
  ...hall,
  id: String(hall.id),
  markerLabel: String(hall.number),
  locationType: 'kingdom-hall',
  customLocation: false
}));

let app;
let auth;
let db;
let map;
let boundaryLayer;
let centerMarker;
let focusedMeetingPointId='';
let currentUser = null;
let railLocations=[],railLoading=false;
let locations = [...BASE_LOCATIONS];
let selectedMeetingPointId = '';
let nearestMeetingPointId = '';
let assignmentsUnsubscribe = null;
let publicReady=false, locationUi, hostingPlanner, parkingUi, rosterUi;
function approvedDestination(point){return Boolean(point)&&isApprovedMeeting(withMeetingStatus(point.id,{...point,...publicLocationData.get(String(point.id))}));}
const cccRoutes=centerRoutes(CENTERS.find(p=>p.id==='ccc'));
async function refreshRoutes(retry=false){
  if(!publicReady)return;
  await cccRoutes.ensure(CONGREGATIONS.map(resolveHome),retry);
  hostingPlanner?.update();
}
function withDrive(c){
  const home=resolveHome(c);
  return {...c,home,centerDrive:cccRoutes.label(home)};
}
function hostingData(){return {ready:publicReady,congregations:CONGREGATIONS.map(withDrive),locations:locations.map(p=>withMeetingStatus(p.id,{...p,...publicLocationData.get(String(p.id)),id:String(p.id)})),centers:CENTERS,assignments:[...assignments].map(([id,a])=>({...a,congregationId:id}))};}
let participationUi,participationSupported=false;const participationRecords=new Map();
let reportDataLoaded=false, reportDataError='', excelExportBusy=false, pdfExportBusy=false;
const addressProfiles = new Map();
const languageProfiles = new Map();
const rosterById = new Map(roster.map(c => [c.id, c]));
const CONGREGATIONS = roster.map(c => ({
  ...c,
  get language() { return effectiveLanguage(c, languageProfiles.get(c.id)); }
}));

async function saveLanguage(id, language, previous) {
  if (!publicReady || !isAdmin()) throw Error('Sign in with assignment edit access and wait for the directory to load.');
  const source = rosterById.get(id);
  if (!source || !languageOptions.includes(language)) throw Error('Choose a language from the list.');
  const reference = doc(db, 'halls', 'congregation-language-' + id.toLowerCase());
  const payload = {recordType: languageType, congregationId: id, language};
  try {
    await runTransaction(db, async transaction => {
      const current = (await transaction.get(reference)).data();
      const latest = effectiveLanguage(source, current);
      if (latest === language) return;
      if (latest !== previous) throw Error('Another editor changed the language. Review the current value and try again.');
      transaction.set(reference, {...payload, updatedAt: serverTimestamp(), updatedByEmail: currentUser.email});
    });
  } catch (error) {
    if (error.code === 'permission-denied') throw Error('Language edits need assignment edit access and the updated Firestore rules in Site Access.');
    throw error;
  }
}

const publicLocationData = new Map();
const assignments = new Map();
const markers = new Map();
const selectedCongregations = new Set();
const serviceDayProfiles=new Map();let serviceDayFocus='',serviceDaysSupported=false,serviceDayAccessRevision=0;
const serviceDaysFor=id=>readServiceDays(serviceDayProfiles.get(id));
const canSaveServiceDays=()=>isAdmin()&&(isOwner()||serviceDaysSupported);
const serviceDayUi=createServiceDaysEditor(document.getElementById('serviceDaysCard'),{save:async(list,days)=>{
 if(!canSaveServiceDays()||!publicReady)throw Error('Sign in and wait for current shared data before saving days.');
 const batch=writeBatch(db);for(const c of list)batch.set(doc(db,'halls',serviceDaysId(c.id)),{...serviceDaysPayload(c,days),updatedAt:serverTimestamp()});await batch.commit();for(const c of list)serviceDayProfiles.set(c.id,serviceDaysPayload(c,days));renderAll();
}});
function renderServiceDays(){renderParticipation();serviceDayUi.update({congregations:CONGREGATIONS,selected:[...selectedCongregations],focus:serviceDayFocus,profiles:serviceDayProfiles,canEdit:canSaveServiceDays(),ready:publicReady,needsRules:isAdmin()&&!isOwner()&&!serviceDaysSupported});}
async function checkServiceDaysAccess(){const token=++serviceDayAccessRevision;serviceDaysSupported=isOwner();renderServiceDays();if(!db||!isAdmin()||isOwner())return;try{await getDocFromServer(doc(db,'siteAccessCapabilities','serviceDaysV1'));if(token===serviceDayAccessRevision)serviceDaysSupported=true;}catch{}if(token===serviceDayAccessRevision)renderServiceDays();}
const revealedCongregations=new Set();let assignmentBusy=false,selectionRevision=0,travelRevision=0,travelUnsubscribers=[],travelRecords=[];
const routeRegister=createTravelRegister(document.getElementById('assignmentTravelRegister'));
function updateTravelRegister(){routeRegister.update({records:travelRecords,locations:[...travelCatalog([...publicLocationData].map(([id,data])=>({...data,id}))),...railLocations],congregations:CONGREGATIONS,access:canView('routes')});}
function subscribeTravelRegister(){
 const token=++travelRevision;travelUnsubscribers.forEach(f=>f());travelUnsubscribers=[];travelRecords=[];updateTravelRegister();
 if(!db||!canView('routes'))return;const lists=new Map();
 for(const type of ['bus-route','route-plan'])travelUnsubscribers.push(onSnapshot(query(collection(db,'reviews'),where('recordType','==',type)),snapshot=>{if(token!==travelRevision)return;lists.set(type,snapshot.docs.map(d=>({...d.data(),id:d.id})));travelRecords=[...lists.values()].flat();updateTravelRegister();},error=>{if(token!==travelRevision)return;lists.delete(type);travelRecords=[...lists.values()].flat();updateTravelRegister();toast('Travel route register could not load: '+error.message,true);}));
}
function selectFromMap(id){
 revealedCongregations.add(id);
 if(isAdmin()){if(selectedCongregations.has(id))selectedCongregations.delete(id);else selectedCongregations.add(id);}
 renderCongregationList();
}
const drives=createDriveTimes({onChange:()=>renderCongregationList()});
const travelInfo=t=>({...t,allowed:true,status:t.status==='over'?'within':t.status,label:t.label.replace(' — over 1 hr 20 min','').replace(' — retry before assigning','')});
const driveState=(c,id)=>travelInfo(drives.state(resolveHome(c),locations.find(p=>p.id===id)));
let travelOverridePointId='';
function travelOverrideEnabled(pointId){return Boolean(pointId)&&isAdmin()&&publicReady&&travelOverridePointId===String(pointId);}
function canAssignTravel(travel,pointId){return true;}
function setTravelOverride(pointId,enabled){
 if(assignmentBusy||!isAdmin()||!publicReady)return;
 if(enabled&&!locations.some(p=>p.id===String(pointId)))return;
 travelOverridePointId=enabled?String(pointId):'';selectionRevision++;renderCongregationList();
}
const availableMeetingPoints=()=>locations.filter(approvedDestination);
function mapTravelState(c){return selectedMeetingPointId?driveState(c,selectedMeetingPointId):{status:'no-destination',allowed:true,label:'Select a meeting point to see driving time'};}
function loadMeetingCoverage(){return Promise.resolve();}
const loadDrives=(id,retry=false)=>drives.ensure(CONGREGATIONS.map(resolveHome),locations.find(p=>p.id===id),{retry});
async function requireEligible(congregations,destination){
 if(!approvedDestination(destination))throw Error('Choose a currently approved meeting point. Conditional, unsuitable and unreviewed locations cannot receive new assignments.');
}

const els = {
  searchInput: document.getElementById('searchInput'),
  statusFilter: document.getElementById('statusFilter'),
  meetingFilter: document.getElementById('meetingFilter'),
  stats: document.getElementById('stats'),
  assignmentDestination: document.getElementById('assignmentDestination'),
  congregationList: document.getElementById('congregationList'),
  visibleCount: document.getElementById('visibleCount'),
  meetingPointList: document.getElementById('meetingPointList'),
  meetingPointCount: document.getElementById('meetingPointCount'),
  selectedPointTitle: document.getElementById('selectedPointTitle'),
  selectedPointCount: document.getElementById('selectedPointCount'),
  selectedPointDetail: document.getElementById('selectedPointDetail'),
  selectedPointCongregations: document.getElementById('selectedPointCongregations'),
  selectedPointActions: document.getElementById('selectedPointActions'),
  filterToPointButton: document.getElementById('filterToPointButton'),
  openPointMapLink: document.getElementById('openPointMapLink'),
  signedOutNote: document.getElementById('signedOutNote'),
  adminControls: document.getElementById('adminControls'),
  selectionCount: document.getElementById('selectionCount'),
  selectAllShownButton: document.getElementById('selectAllShownButton'),
  clearSelectionButton: document.getElementById('clearSelectionButton'),
  assignSelectedButton: document.getElementById('assignSelectedButton'),
  unassignSelectedButton: document.getElementById('unassignSelectedButton'),
  progressBar: document.getElementById('progressBar'),
  progressText: document.getElementById('progressText'),
  loginButton: document.getElementById('loginButton'),
  signOutButton: document.getElementById('signOutButton'),
  loginModal: document.getElementById('loginModal'),
  loginForm: document.getElementById('loginForm'),
  loginEmail: document.getElementById('loginEmail'),
  loginPassword: document.getElementById('loginPassword'),
  toast: document.getElementById('toast')
};

const updatePublisherCoverage=mountPublisherPlanning(document.getElementById('publisherCoverage'),CONGREGATIONS,escapeHtml);
const reportUi=createAssignmentReport(document.getElementById('assignmentReport'),{
  onChange:()=>renderAssignmentReport(), onValidityChange:()=>updateReportExportButtons()
});
function currentAssignmentReport(delegatesPerCongregation=reportUi.getValue()){
  return buildAssignmentReport({congregations:CONGREGATIONS,locations,assignmentFor,serviceDaysFor,delegatesPerCongregation,sharedReady:publicReady});
}
function updateRailPrintButtons(){
  for(const id of ['printRailAll','printRailAlternatives','printRailNetwork'])document.getElementById(id).disabled=!publicReady;
  document.getElementById('printRailSelected').disabled=!publicReady||!railPicks.length;
  document.getElementById('railPrintStatus').textContent=!publicReady?'Waiting for current assignments. Reference maps are available above.':!railPicks.length?'No stations selected in this plan.':'';
}
function updateReportExportButtons(){
  const unavailable=!reportDataLoaded||!reportUi.valid();
  document.getElementById('locationMaps').disabled=!publicReady;
  updateRailPrintButtons();
  document.getElementById('exportAssignments').disabled=unavailable||excelExportBusy;
  document.getElementById('exportAssignmentPdf').disabled=unavailable||pdfExportBusy;
}
function renderAssignmentReport(){
  const report=currentAssignmentReport();
  reportUi.update(report,{available:reportDataLoaded,unavailableMessage:reportDataError});
  updatePublisherCoverage(report,reportDataLoaded);
  updateReportExportButtons();
}
function reportExportFactor(){
  if(!reportDataLoaded)throw Error('Wait for saved assignments and service days to load before exporting.');
  return reportUi.validatedValue();
}

function clean(value = '') {
  return String(value ?? '').trim();
}

function escapeHtml(value = '') {
  return String(value ?? '').replace(/[&<>'"]/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  }[char]));
}

function isAdmin() { return canEdit('assignments'); }

function markerLabel(location) {
  return clean(location.markerLabel || location.number || 'M');
}

function locationTypeLabel(location) {
  if(location.locationType==='rail-station')return 'Light rail / RTD station';
  if (location.locationType === 'meeting-area') return 'Other meeting area';
  if (location.customLocation) return 'Added Kingdom Hall';
  return 'Current Kingdom Hall';
}

function assignmentDocumentId(congregationId) {
  return `congregation-${String(congregationId).toLowerCase()}`;
}

function toast(message, error = false) {
  els.toast.textContent = message;
  els.toast.className = `toast show${error ? ' error' : ''}`;
  clearTimeout(els.toast._timer);
  els.toast._timer = setTimeout(() => { els.toast.className = 'toast'; }, 3800);
}

function friendlyError(error) {
  const code = error?.code || '';
  if (code.includes('invalid-credential')) return 'The email or password is not correct.';
  if (code.includes('permission-denied')) return 'Firebase denied this change. Confirm the administrator sign-in and published Firestore rules.';
  if (code.includes('network-request-failed') || code.includes('unavailable')) return 'The network or Firebase service is temporarily unavailable.';
  if (code.includes('unauthorized-domain')) return 'Add letdesignworks.github.io under Firebase Authentication → Settings → Authorized domains.';
  return error?.message?.replace(/^Firebase:\s*/, '') || 'Unknown error';
}

function normalizeAddress(address = '') {
  return String(address)
    .toLowerCase()
    .replace(/\bavenue\b/g, 'ave')
    .replace(/\bstreet\b/g, 'st')
    .replace(/\broad\b/g, 'rd')
    .replace(/\bdrive\b/g, 'dr')
    .replace(/\bboulevard\b/g, 'blvd')
    .replace(/\bcircle\b/g, 'cir')
    .replace(/\btrail\b/g, 'trl')
    .replace(/\s+/g, ' ')
    .replace(/[.,#]/g, '')
    .trim();
}

function streetAddressKey(address = '') {
  return normalizeAddress(String(address).split(',')[0]);
}

function homeLocationFor(congregation) {
  const key = addressKey(resolveHome(congregation).address);
  return key ? locations.find(location => addressKey(location.address) === key) || null : null;
}

function resolveHome(congregation){return homeFor(congregation,addressProfiles.get(congregation.id),[...locations,...HOME_POINTS]);}

function normalizeCustomLocation(id, data) {
  const lat = Number(data.lat);
  const lng = Number(data.lng);
  if (data.customLocation !== true || !validPoint(data.lat,data.lng)) return null;
  const congregations = Array.isArray(data.congregations) ? data.congregations.map(clean).filter(Boolean) : [];
  return {
    id: String(id),
    markerLabel: clean(data.markerLabel || data.number || 'M'),
    number: clean(data.markerLabel || data.number || 'M'),
    name: clean(data.name || 'Added meeting point'),
    address: clean(data.address || ''),
    lat,
    lng,
    congregations,
    congregationCount: congregations.length,
    locationType: data.locationType === 'meeting-area' ? 'meeting-area' : 'kingdom-hall',
    planningArea: data.planningArea || 'other',
    customLocation: true
  };
}

function rebuildLocations() {
  const custom = [];
  for (const [id, data] of publicLocationData.entries()) {
    const location = normalizeCustomLocation(id, data);
    if (location) custom.push(location);
  }
  custom.sort((a, b) => Number(a.locationType==='rail-station')-Number(b.locationType==='rail-station')||markerLabel(a).localeCompare(markerLabel(b), undefined, { numeric: true })||a.name.localeCompare(b.name));
  locations = [...BASE_LOCATIONS, ...custom, ...railLocations];
  populateMeetingPointOptions();
  syncMarkers();
  renderMeetingPointList();
  renderSelectedMeetingPoint();
}

function assignmentFor(congregationId) {
  return assignments.get(String(congregationId)) || null;
}

// Manual entries are independent, writable records. Read dated assignments from
// the selected hosting plan without flattening multiple stops into one record.
let scheduleKey='',viewPlan=null,spotId='',formerSpot=new Map();
function scheduleFor(id){return els.dailyStops?.get(id)||[];}
function scheduleMarkup(id,at=''){
 const groups=scheduleFor(id).filter(g=>!at||g.meetingPointId===at);
 if(!groups.length)return '';
 return '<div class="schedule-slots">'+groups.map(g=>{
   const status=g.status||(viewPlan?.proposal?'Proposed':'Scheduled');
   const toggle=isAdmin()?'<button type="button" class="text-button" data-decision="'+escapeHtml(g.group)+'">'+(status==='Official'?'Return to proposed':'Make official')+'</button>':'';
   const site=locations.find(p=>p.id===g.meetingPointId);
   const place=site?'<button type="button" data-stop-map="'+escapeHtml(g.meetingPointId)+'" data-stop-home="'+escapeHtml(id)+'" title="Show this congregation and meeting point on the map">'+escapeHtml(g.place)+'</button>':escapeHtml(g.place);
   return '<div class="scheduled-stop"><div class="decision-line"><span class="decision-badge'+(status==='Official'?' official':'')+'">'+escapeHtml(status)+'</span>'+toggle+'</div><b>'+escapeHtml(dateLabel(g.date)+' · '+volunteerRole(g))+'</b>'+place+
    (g.volunteerPartners?'<small class="volunteer-label">'+escapeHtml(g.volunteerPartners)+'</small>':'')+
    (g.address?'<small>'+escapeHtml(g.address)+'</small>':'')+
    (!approvedDestination(site)?'<small class="check-site">Check location approval</small>':'')+'</div>';
 }).join('')+'</div>';
}
function displaySchedule(plan,index,choice){
 const active=Boolean(plan?.slots?.length);
  hostingPlanner.updateLocationReview(document.getElementById('directoryLocationReview'),plan);
  const key=JSON.stringify([plan,Array.from(index),choice,canView('assignments'),isAdmin(),publicReady]);
 if(scheduleKey===key)return;
 scheduleKey=key;
 if(active&&!viewPlan)document.getElementById('showAssignedDirectory').checked=true;
 viewPlan=active?plan:null;
 els.dailyStops=mapSchedule(index,viewPlan,rosterById);
 const info=document.getElementById('directoryScheduleInfo');
 info.textContent=active?plan.name+' · '+assignmentCheck(plan,rosterById)+' · '+plan.slots.filter(s=>s.official).length+' of '+plan.slots.length+' group locations official.':
  choice==='map'?'Showing only manual map assignments.':
  !canView('assignments')?'Showing manual assignments. Sign in with assignment access to see the shared schedule.':'No groups in this view. Choose a saved schedule or open Daily hosting.';
 for(const id of ['scheduleExcel','schedulePrint','mapReportsNote'])document.getElementById(id).hidden=!active;
 document.getElementById('exportAssignments').textContent=active?'Manual map Excel':'Export Excel';
 document.getElementById('exportAssignmentPdf').textContent=active?'Manual map PDF':'Print / Save PDF';
 document.getElementById('resetAllAssignments').textContent=active?'Clear manual assignments':'Unassign all';
 updateRailPicks(viewPlan?.railStops||hostingPlanner?.getPlan()?.railStops||railDefaults);
 renderCongregationList();renderMeetingPointList();renderSelectedMeetingPoint();syncMarkers();renderMeetingFocus();
}
function meetingPointForAssignment(assignment) {
  if (!assignment) return null;
  return locations.find(location => location.id === String(assignment.meetingPointId)) || null;
}

function assignedCongregationsAt(locationId) {
  const id=String(locationId);
  return CONGREGATIONS.filter(c=>assignmentFor(c.id)?.meetingPointId===id||scheduleFor(c.id).some(g=>g.meetingPointId===id));
}

function assignedCountAt(locationId) {
  return mapCounts(assignedCongregationsAt(locationId));
}

function meetingPointIcon(location,{count,volunteers}) {
  const badge=volunteerBadge(volunteers);
  const ix=map?.recommendedStops?.findIndex(p=>p.id===location.id)??-1;
  const pair=map?.pairedSites?.get(location.id);
  if(pair&&!map?.railOnly)return tagMeetingIcon(L.divIcon({className:'pair-pin',html:'<span>M'+pair+'</span>'+badge,iconSize:[42,42],iconAnchor:[37,21],popupAnchor:[-15,-19]}),location);
  if(ix>=0)return tagMeetingIcon(L.divIcon({className:'rail-recommendation',html:'<span>★ '+(ix+1)+'</span>'+badge,iconSize:[44,36],iconAnchor:[22,18]}),location);
  const selected = location.id === selectedMeetingPointId;
  const className = location.locationType==='rail-station'?'rail-station':location.locationType === 'meeting-area'
    ? 'meeting-area'
    : (location.customLocation ? 'added-hall' : '');
  return tagMeetingIcon(L.divIcon({
    className: '',
    html: `<div class="meeting-map-pin ${className}${selected ? ' selected' : ''}">
      <span>${escapeHtml(markerLabel(location))}</span>
      ${count ? `<span class="assignment-count">${count}</span>` : ''}
    </div>${badge}`,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
    popupAnchor: [0, -20]
  }),location);
}

function initMap() {
  if (!window.L) {
    document.getElementById('map').innerHTML = '<div style="padding:24px">The map library could not load. The congregation assignment list remains available.</div>';
    return;
  }

  map = L.map('map', { zoomControl: true, attributionControl: true }).setView(DTC, 10);
  map.recommendedStops=railPicks;
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);

  boundaryLayer = L.polygon(DTC_BOUNDARY, {
    color: '#0b4da2',
    weight: 2.5,
    dashArray: '9 7',
    fillColor: '#4d9cdb',
    fillOpacity: .035,
    interactive: false
  }).addTo(map);

  centerMarker = addLandmarkReferences(map);
  centerMarker.eachLayer(marker=>marker.on('click',()=>focusMapPoint(map,marker.getLatLng())));

  map.fitBounds(boundaryLayer.getBounds(), { padding: [20, 20] });
  syncMarkers();
}

function syncMarkers() {
  if (!map) return;
  const visibleLocations=map.railOnly?locations.filter(p=>map.recommendedStops?.some(s=>s.id===p.id)):focusedMeetingPointId?locations.filter(p=>p.id===focusedMeetingPointId):locations.filter(p=>p.locationType!=='rail-station'||document.getElementById('showRailMeetingPoints').checked||p.id===selectedMeetingPointId||map.pairedSites?.has(p.id));
  const active = new Set(visibleLocations.map(location => location.id));
  for(const layer of [boundaryLayer,centerMarker])if(layer){if(focusedMeetingPointId||map.railOnly)map.removeLayer(layer);else if(!map.hasLayer(layer))layer.addTo(map);}

  for (const [id, marker] of markers.entries()) {
    if (!active.has(id)) {
      map.removeLayer(marker);
      markers.delete(id);
    }
  }

  for (const location of visibleLocations) {
    let marker = markers.get(location.id);
    const counts = assignedCountAt(location.id);
    const pick=location.locationType==='rail-station' && map.recommendedStops?.find(r=>r.id===location.id);
    const tooltip = pick ? location.name+' → '+pick.place+' · '+pick.address+' · '+counts.label+' · Check access' : `${markerLabel(location)} — ${location.name} • ${counts.label}`;

    if (!marker) {
      marker = L.marker([location.lat, location.lng], { icon: meetingPointIcon(location,counts) }).addTo(map);
      marker.on('click', () => selectMeetingPoint(location.id, true));
      marker.bindTooltip(escapeHtml(tooltip), { direction: 'top', offset: [0, -16] });
      markers.set(location.id, marker);
    } else {
      marker.setLatLng([location.lat, location.lng]);
      marker.setIcon(meetingPointIcon(location,counts));
      marker.setTooltipContent(escapeHtml(tooltip));
    }
    marker.getElement?.()?.setAttribute('aria-label',tooltip);
    marker.setZIndexOffset?.(map.pairedSites?.has(location.id)?4100:pick?2200:0);
  }
}

function sortedLocations() {
  return [...locations].sort((a, b) => markerLabel(a).localeCompare(markerLabel(b), undefined, { numeric: true }));
}

function optionGroup(label, items) {
  if (!items.length) return '';
  return `<optgroup label="${escapeHtml(label)}">${items.map(location =>
    `<option value="${escapeHtml(location.id)}">${escapeHtml(markerLabel(location))} — ${escapeHtml(location.name)}</option>`
  ).join('')}</optgroup>`;
}

function populateMeetingPointOptions() {
  const previousDestination = els.assignmentDestination.value;
  const previousFilter = els.meetingFilter.value;

  const base = sortedLocations().filter(location => !location.customLocation&&location.locationType!=='rail-station');
  const addedHalls = sortedLocations().filter(location => location.customLocation && location.locationType !== 'meeting-area');
  const meetingAreas = sortedLocations().filter(location => location.locationType === 'meeting-area');

  const groupedOptions =
    optionGroup('Current Kingdom Halls', base) +
    optionGroup('Added Kingdom Halls', addedHalls) +
    optionGroup('Other meeting areas', meetingAreas) + optionGroup('Light rail / RTD stations',sortedLocations().filter(p=>p.locationType==='rail-station'));

  els.assignmentDestination.innerHTML =
    '<option value="">Choose an approved meeting point…</option>' + optionGroup('Current Kingdom Halls',base.filter(approvedDestination)) + optionGroup('Added Kingdom Halls',addedHalls.filter(approvedDestination)) + optionGroup('Other meeting areas',meetingAreas.filter(approvedDestination)) + optionGroup('Light rail / RTD stations',sortedLocations().filter(p=>p.locationType==='rail-station'&&approvedDestination(p)));

  els.meetingFilter.innerHTML =
    '<option value="all">All meeting points</option>' +
    '<option value="unassigned">Unassigned congregations</option>' +
    groupedOptions;

  if ([...els.assignmentDestination.options].some(option => option.value === previousDestination)) {
    els.assignmentDestination.value = previousDestination;
  } else if (selectedMeetingPointId && [...els.assignmentDestination.options].some(option => option.value === selectedMeetingPointId)) {
    els.assignmentDestination.value = selectedMeetingPointId;
  }

  if ([...els.meetingFilter.options].some(option => option.value === previousFilter)) {
    els.meetingFilter.value = previousFilter;
  } else {
    els.meetingFilter.value = 'all';
  }
}

function selectMeetingPoint(id, pan = false, keepFilters = false, overview = false) {
  const location = locations.find(item => item.id === String(id));
  if (!location) return;

  if(map?.railOnly&&!map.recommendedStops?.some(s=>s.id===location.id))restoreMap(false);
  if(selectedMeetingPointId!==location.id)travelOverridePointId='';
  selectedMeetingPointId = location.id;
  selectionRevision++;
  nearestMeetingPointId = location.id;
  routeRegister.meeting(location.id);
  if(focusedMeetingPointId)focusedMeetingPointId=location.id;
  void loadDrives(location.id);
  if(!keepFilters){els.searchInput.value='';els.statusFilter.value='all';els.meetingFilter.value='all';document.getElementById('addressFilter').value='all';}
  if(focusedMeetingPointId)els.meetingFilter.value=location.id;
  if (isAdmin()) els.assignmentDestination.value = approvedDestination(location)?location.id:'';
  syncMarkers();
  renderMeetingPointList();
  renderSelectedMeetingPoint(pan);

  locationUi?.meetingPointChosen(location);
  renderCongregationList();
  renderMeetingFocus();
  if (pan && map) {
    if(overview){
      const homes=assignedCongregationsAt(location.id).map(c=>resolveHome(c).point).filter(Boolean);
      map.fitBounds([[location.lat,location.lng],...homes.map(p=>[p.lat,p.lng])],{padding:[55,55],maxZoom:13});
    }else focusMapPoint(map,location);
    markers.get(location.id)?.openTooltip();
  }
}

function focusMeetingPoint(id=selectedMeetingPointId,overview=true){
  if(!locations.some(p=>p.id===id))return;
  focusedMeetingPointId=id;
  els.searchInput.value='';els.statusFilter.value='all';els.meetingFilter.value=id;document.getElementById('addressFilter').value='all';
  selectMeetingPoint(id,true,true,overview);
  document.getElementById('map').scrollIntoView({behavior:'smooth',block:'center'});
}
function clearMeetingFocus(fit=false){
  focusedMeetingPointId='';els.meetingFilter.value='all';
  renderAll();
  if(fit&&map){
    const points=[...locations,...CONGREGATIONS.map(c=>resolveHome(c).point).filter(Boolean)].filter(p=>validPoint(p.lat,p.lng));
    if(points.length)map.fitBounds(points.map(p=>[p.lat,p.lng]),{padding:[55,55],maxZoom:13});
  }
}
function renderMeetingFocus(){
  const note=document.getElementById('assignmentMapNote'),point=locations.find(p=>p.id===focusedMeetingPointId);
  note.classList.toggle('meeting-focused',Boolean(point));
  if(!point){
    note.textContent='Select a point to zoom to its area. Press Esc to clear the current selection and choose something else. Magenta homes with green check marks are assigned. Blue highlights show selections; purple homes are unassigned. Travel time does not restrict assignment. Use the travel-area overlays to compare driving areas. Green lines show manual or scheduled assignments. Dashed purple lines show suggestions.';
    return;
  }
  const assigned=assignedCongregationsAt(point.id),mapped=assigned.filter(c=>resolveHome(c).point).length,missing=assigned.length-mapped;
  note.innerHTML='<strong>'+escapeHtml(markerLabel(point)+' — '+point.name)+'</strong><br>'+assigned.length+' assigned congregation'+(assigned.length===1?'':'s')+mapCounts(assigned).detail+' · '+mapped+' with map pins'+(missing?' · '+missing+' need an address or map pin':'')+'<br>Green lines connect congregation homes to this meeting spot. Press Esc to leave this selection.<br><button type="button" class="text-button" id="showAllMeetingLocations">Show all locations</button>';
  document.getElementById('showAllMeetingLocations').addEventListener('click',()=>clearMeetingFocus(true));
}

function unassignButton(congregation) {
  if (!isAdmin()) return '';
  return '<button type="button" class="text-button unassign-button" data-unassign="'+escapeHtml(congregation.id)+'" aria-label="Unassign '+escapeHtml(congregation.name)+' from its meeting point" '+(publicReady?'':'disabled')+'>Unassign</button>';
}
function bindUnassignButtons(container) {
  container.querySelectorAll('[data-unassign]').forEach(button=>button.addEventListener('click',async event=>{
    event.stopPropagation();button.disabled=true;button.textContent='Unassigning…';
    try{await locationUi?.unassign(button.dataset.unassign);}
    finally{button.disabled=!isAdmin()||!publicReady;button.textContent='Unassign';}
  }));
}

function renderMeetingDays(location, open) {
  const panel = document.getElementById('meetingDayPanel');
  if (!location || (!open && panel.dataset.site!==location.id)) {
    panel.hidden=true;
    delete panel.dataset.site;
    panel.replaceChildren();
    return;
  }
  const report=viewPlan ? hostingReport(viewPlan,hostingData()) : null;
  const manual=CONGREGATIONS.filter(c=>assignmentFor(c.id)?.meetingPointId===location.id)
    .map(c=>({c,weekdays:serviceDaysFor(c.id)}));
  const html=meetingPanel(location,report,manual,publicReady);
  if (open || panel.innerHTML!==html) panel.innerHTML=html;
  panel.dataset.site=location.id;
  panel.hidden=false;
  panel.onclick=event=>{
    if(!event.target.closest('[data-close-days]'))return;
    panel.hidden=true;
    delete panel.dataset.site;
    const mapNode=document.getElementById('map');
    if(window.matchMedia('(max-width:820px)').matches)mapNode.scrollIntoView({block:'center'});
    mapNode.focus({preventScroll:true});
  };
  if (open) {
    panel.parentElement.scrollTop=0;
    panel.focus({preventScroll:true});
    if(window.matchMedia('(max-width:820px)').matches)panel.scrollIntoView({block:'start'});
    else if (panel.getBoundingClientRect().top < 60) panel.scrollIntoView({block:'start'});
  }
}

function renderSelectedMeetingPoint(open = false) {
  const location = locations.find(item => item.id === selectedMeetingPointId);
  renderMeetingDays(location,open);
  parkingUi?.selectStation(location);
  if (!location) {
    els.selectedPointTitle.textContent = 'Select a meeting point';
    els.selectedPointCount.textContent = '0 assigned';
    els.selectedPointDetail.textContent = 'Tap a marker or choose a meeting point below to see its assignment list.';
    els.selectedPointCongregations.innerHTML = '';
    els.selectedPointActions.hidden = true;
    return;
  }

  const assigned = assignedCongregationsAt(location.id);
  els.selectedPointTitle.textContent = `${markerLabel(location)} — ${location.name}`;
  els.selectedPointCount.textContent = mapCounts(assigned).label;
  els.selectedPointDetail.innerHTML = (approvedDestination(location)?'<p>Approved for field service hosting.</p>':'<p class="hp-approval-warning">Not approved for new assignments. Review any existing congregation assignments at this location.</p>')+`<strong>${escapeHtml(locationTypeLabel(location))}</strong><span class="address">${escapeHtml(location.address || 'Saved map coordinates')}</span>${location.railNote?'<small>'+escapeHtml(location.railNote)+'</small>':''}`;
  els.selectedPointCongregations.innerHTML = assigned.length
    ? [...assigned].sort((a,b)=>Number(a.planningRole==='volunteer-only')-Number(b.planningRole==='volunteer-only')).map(congregation => `<div class="assigned-name${congregation.planningRole==='volunteer-only'?' reserve-congregation':''}"><span>${escapeHtml(congregation.name)}<small> · ${escapeHtml(publisherLabel(congregation))} · ${isVolunteer(congregation)?'<strong class="volunteer-label">Volunteer-only</strong>':escapeHtml(roleLabel(congregation))}</small></span>${scheduleMarkup(congregation.id,location.id)}${assignmentFor(congregation.id)?.meetingPointId===location.id?unassignButton(congregation):''}</div>`).join('')
    : '<div class="empty-list">No congregations have been assigned to this meeting point.</div>';
  bindUnassignButtons(els.selectedPointCongregations);
  els.selectedPointActions.hidden = false;
  els.openPointMapLink.textContent = location.locationType==='rail-station'?'View station in Google Maps':'Open in Google Maps';
  els.openPointMapLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location.locationType==='rail-station'?`${location.lat},${location.lng}`:location.address || `${location.lat},${location.lng}`)}`;
}

function renderMeetingPointList() {
  const use=els.drawLocationUse?.();
  const search=clean(document.getElementById('meetingPointSearch').value).toLowerCase();
  const includeRail=document.getElementById('showRailMeetingList')?.checked!==false;
  const points = sortedLocations().filter(p=>(map?.railOnly?railPicks.some(r=>r.id===p.id):includeRail||p.locationType!=='rail-station')&&(!search||(p.name+' '+p.address+' '+(p.lines||[]).join(' ')).toLowerCase().includes(search)));
  els.meetingPointCount.textContent = `${points.length} points`;
  els.meetingPointList.innerHTML = points.map(location => {
    const {count,volunteers} = assignedCountAt(location.id);
    const markerClass = location.locationType==='rail-station'?'rail-station':location.locationType === 'meeting-area'
      ? 'meeting'
      : (location.customLocation ? 'added' : '');
    return `<button class="meeting-point-row${location.id === selectedMeetingPointId ? ' active' : ''}" type="button" data-point="${escapeHtml(location.id)}">
      <span class="point-marker ${markerClass}">${escapeHtml(markerLabel(location))}</span>
      <span><strong>${escapeHtml(location.name)}</strong><small>${escapeHtml(location.address || locationTypeLabel(location))}${approvedDestination(location)?' · Approved':' · Not approved for new assignments'}</small>${volunteers?'<small class="volunteer-label">'+volunteers+' volunteer-only</small>':''}${use?.byId.has(location.id)?useTag(use.byId.get(location.id)):''}</span>
      <span class="point-count${count ? ' has-assignments' : ''}">${count}</span>
    </button>`;
  }).join('')||'<div class="empty-list">No meeting points match these filters.</div>';

  els.meetingPointList.querySelectorAll('[data-point]').forEach(button => {
    button.addEventListener('click', () => selectMeetingPoint(button.dataset.point, true));
  });
}

function filteredCongregations({forMap=false}={}) {
  // Ignore credentials a browser may have autofilled into the search box before sign-in.
  if(els.searchInput.value&&els.loginEmail?.value&&els.searchInput.value===els.loginEmail.value)els.searchInput.value='';
  const query = clean(els.searchInput.value).toLowerCase();
  const status = els.statusFilter.value;
  const meeting = els.meetingFilter.value;

  const role = document.getElementById('planningRoleFilter').value;
  const visible = CONGREGATIONS.filter(congregation => {
    if(role !== 'all' && role !== congregation.planningRole)return false;
    const assignment = assignmentFor(congregation.id);
    const stops=els.dailyStops?.get(congregation.id)||[];
    const venue=focusedMeetingPointId||(!['all','unassigned'].includes(meeting)?meeting:'');
    const manualHere=assignment&&(!venue||String(assignment.meetingPointId)===venue);
    const here=venue?stops.filter(g=>g.meetingPointId===venue):stops;
    if(venue&&!manualHere&&!here.length)return false;
    if(!query&&!forMap&&(revealedCongregations.has(congregation.id)||selectedCongregations.has(congregation.id)))return true;
    if(!query&&!forMap&&(assignment||stops.length)&&!document.getElementById('showAssignedDirectory').checked&&!focusedMeetingPointId&&status!=='assigned'&&meeting==='all')return false;
    const point = meetingPointForAssignment(assignment);
    const isAssigned = Boolean(assignment||stops.length);
    const dayFilter=document.getElementById('serviceDayFilter').value;
    if(dayFilter!=='all'){
      const days=[...here.map(g=>g.weekday),...((manualHere||!venue)?serviceDaysFor(congregation.id):[])];
      if(dayFilter==='unset'?days.length:!days.includes(dayFilter))return false;
    }

    const home=resolveHome(congregation), addressFilter=document.getElementById('addressFilter').value;
    if(addressFilter!=='all'&&home.status!==addressFilter)return false;
    if (status === 'assigned' && !isAssigned) return false;
    if (status === 'unassigned' && isAssigned) return false;
    if (meeting === 'unassigned' && isAssigned) return false;


    if (!query) return true;
    return [
      congregation.name,
      congregation.sourceName,
      home.address,
      congregation.number,
      congregation.language,
      assignment?.meetingPointName,
      assignment?.meetingPointAddress,
      ...here.flatMap(g=>[g.place,g.address,g.weekday,g.date,g.partners]),
      point?.name,
      point?.address
    ].filter(Boolean).join(' ').toLowerCase().includes(query);
  });
  const reference=locations.find(p=>p.id===nearestMeetingPointId);
  const ranked=rankCongregations(visible,reference,resolveHome);
  if(!forMap){const revealed=c=>revealedCongregations.has(c.id)||selectedCongregations.has(c.id);ranked.sort((a,b)=>Number(revealed(b))-Number(revealed(a)));}
  return ranked;
}

function renderStats() {
  const total = CONGREGATIONS.length;
  const assigned = CONGREGATIONS.filter(c=>assignmentFor(c.id)||scheduleFor(c.id).length).length;
  const unassigned = total - assigned;
  const percent = total ? Math.round((assigned / total) * 100) : 0;
  if(!publicReady&&!assigned&&!viewPlan){
    els.stats.innerHTML='<span class="stat">'+total+' congregations</span><span class="stat">Checking assignments…</span>';
    els.progressText.textContent='Waiting for assignment data…';
    els.progressBar.style.width='0%';
    return;
  }

  els.stats.innerHTML = `
    <span class="stat">${total} congregations</span>
    <span class="stat assigned">${assigned} assigned</span>
    <span class="stat unassigned">${unassigned} unassigned</span>
    ${selectedCongregations.size ? `<span class="stat">${selectedCongregations.size} selected</span>` : ''}
  `;
  els.progressBar.style.width = `${percent}%`;
  els.progressText.textContent = `${assigned} of ${total} assigned (${percent}%)`;
}

function renderSelectionControls() {
  renderServiceDays();
  const count = selectedCongregations.size;
  const pointId=els.assignmentDestination.value,selected=[...selectedCongregations].map(id=>CONGREGATIONS.find(c=>c.id===id)).filter(Boolean);
  const blocked=[];const travelMessage='No driving-time limit applies. Choose an approved meeting point.';
  document.getElementById('selectionTravelStatus').hidden=!travelMessage;
  document.getElementById('selectionTravelStatus').textContent=travelMessage;
  els.selectionCount.textContent = `${count} selected`;
  els.assignSelectedButton.disabled = !isAdmin() || !publicReady || count === 0 || !els.assignmentDestination.value || blocked.length>0 || !approvedDestination(locations.find(p=>p.id===pointId));
  els.unassignSelectedButton.disabled = !isAdmin() || !publicReady || count === 0;
  els.clearSelectionButton.disabled = count === 0;
  const point=locations.find(p=>p.id===els.assignmentDestination.value);
  document.getElementById('mapSelectionCount').textContent=count+' selected';
  document.getElementById('mapSelectionNames').textContent=CONGREGATIONS.filter(c=>selectedCongregations.has(c.id)).map(c=>volunteerName(c)).join(' · ');
  document.getElementById('mapAssignmentDestination').textContent=point?'Assign to: '+point.name:'Click a meeting-point marker to choose the destination.';
  document.getElementById('mapAssignSelected').disabled=assignmentBusy||els.assignSelectedButton.disabled;
  document.getElementById('mapUnassignSelected').disabled=assignmentBusy||els.unassignSelectedButton.disabled;
  document.getElementById('mapAssignmentStatus').textContent=assignmentBusy?'Saving assignments…':!isAdmin()?'Sign in to select and assign congregations.':travelMessage?travelMessage:'Select one or several congregation pins, then a meeting point.';
  els.assignSelectedButton.disabled=assignmentBusy||els.assignSelectedButton.disabled;
  els.unassignSelectedButton.disabled=assignmentBusy||els.unassignSelectedButton.disabled;
  renderStats();
  const reset=document.getElementById('resetAllAssignments');if(reset)reset.disabled=assignmentBusy||!publicReady||!isOwner();
}

function renderCongregationList() {
  if(!selectedMeetingPointId)void loadMeetingCoverage();
  const visible = filteredCongregations();
  const filterCount = [...document.querySelectorAll('#directoryFilters select')].filter(field => field.value && field.value !== 'all').length;
  document.getElementById('filterCount').textContent = filterCount ? '(' + filterCount + ' active)' : '';
  els.visibleCount.textContent = `${visible.length} shown`;
  const near=locations.find(p=>p.id===nearestMeetingPointId);
  document.getElementById('directoryOrder').textContent=near?'Closest to '+markerLabel(near)+' — '+near.name+' · straight-line distance; addresses without pins appear last.':'Alphabetical order. Select a meeting point to list congregations nearest to it.';
  document.getElementById('clearNearestSort').hidden=!near;
  const travelPoint=locations.find(p=>p.id===selectedMeetingPointId);
  const times=CONGREGATIONS.map(mapTravelState);
  document.getElementById('driveTimeStatus').textContent=travelPoint?'Driving times to '+travelPoint.name+' are information only and do not prevent assignments.':'No driving-time restriction. Turn on travel areas to compare locations.';
  document.getElementById('retryDriveTimes').hidden=!travelPoint&&!times.some(t=>t.status==='unknown');

  const congregationRow = congregation => {
    const assignment = assignmentFor(congregation.id);
    const point = meetingPointForAssignment(assignment);
    const homeLocation = homeLocationFor(congregation);
    const home = resolveHome(congregation);
    const addressLabels={missing:'Missing address', 'pin-needed':'Address needs map pin', review:'Address needs review', mapped:'Address mapped'};
    const stops=scheduleFor(congregation.id);
    const assigned = Boolean(assignment||stops.length);
    const selected = selectedCongregations.has(congregation.id);
    const travel=mapTravelState(congregation);

    const assignmentName = point?.name || assignment?.meetingPointName || 'Assigned location not found';
    const assignmentLabel = point ? markerLabel(point) : assignment?.meetingPointLabel || '';
    const assignmentAddress = point?.address || assignment?.meetingPointAddress || '';

    return `<div class="congregation-row${congregation.planningRole==='volunteer-only'?' reserve-congregation':''}${assigned ? ' assigned' : ''}${stops.length?' has-schedule':''}${selected ? ' selected' : ''}${travel.status==='over'?' over-limit':''}" data-congregation="${escapeHtml(congregation.id)}">
      <input type="checkbox" aria-label="Select ${escapeHtml(volunteerName(congregation))}" data-select="${escapeHtml(congregation.id)}" ${selected ? 'checked' : ''} ${isAdmin()&&(selected||!selectedMeetingPointId||canAssignTravel(travel,selectedMeetingPointId)) ? '' : 'disabled'}>
      <div class="congregation-main">
        <button class="congregation-name" data-open-home="${escapeHtml(congregation.id)}" type="button">${escapeHtml(congregation.name)}</button><span class="selection-indicator" data-selection-indicator hidden>Selected congregation</span>
        ${els.spotCard?.(congregation)||''}
        <small>${escapeHtml([congregation.number?"No. "+congregation.number:"",congregation.language,publisherLabel(congregation),isVolunteer(congregation)?'Volunteer-only':roleLabel(congregation)].filter(Boolean).join(" · "))}</small>
        <small class="service-days-label">Service days: ${escapeHtml(serviceDaysLabel([...new Set([...serviceDaysFor(congregation.id),...stops.map(g=>g.weekday)])]))}</small>
        <small>Current congregation address: ${escapeHtml(home.address||"Not provided")}</small>
        ${near?`<small class="proximity-chip">${home.point?distanceMiles(home.point,near).toFixed(1)+' mi to this meeting point (straight-line)':'Distance unavailable — add an address and map pin'}</small>`:''}
        <span class="address-chip ${home.status}">${addressLabels[home.status]}</span>
        ${selectedMeetingPointId||travel.status==='over'?`<small class="travel-chip ${travel.status}">${escapeHtml(travel.label)}</small>`:''}
        <button class="text-button" data-roster-id="${escapeHtml(congregation.id)}" type="button">Details &amp; contacts</button>
        <button class="text-button" data-edit-home="${escapeHtml(congregation.id)}" type="button">${home.address?"Edit address / pin":"Add address"}</button>
        ${homeLocation ? `<small class="home-map-chip">Home Hall on map: ${escapeHtml(markerLabel(homeLocation))} — ${escapeHtml(homeLocation.name)}</small>` : ''}
      </div>
      <div class="assignment-status">
        ${scheduleMarkup(congregation.id)}
        ${assignment ? `<span class="status-chip assigned">${viewPlan?'Manual assignment':'✓ Assigned'}</span><strong>${escapeHtml(assignmentLabel ? `${assignmentLabel} — ${assignmentName}` : assignmentName)}</strong><small>${escapeHtml(assignmentAddress)}</small>${unassignButton(congregation)}` :
          stops.length?'':!publicReady&&!viewPlan?'<small>Checking assignments…</small>':`<span class="status-chip unassigned">${viewPlan?'Unscheduled':"Unassigned"}</span><small>${viewPlan?'No group in this schedule':'No manual meeting point'}</small>`}
      </div>
    </div>`;
  };
  els.congregationList.innerHTML = [['invited','Invited congregations'],['volunteer-only','Volunteer-only congregations'],['unlisted','Role unverified']].map(([role,title])=>{
    const members=visible.filter(c=>c.planningRole===role);
    return members.length ? '<h3 class="publisher-group-title">'+title+' ('+members.length+')</h3>'+members.map(congregationRow).join('') : '';
  }).join('') || '<div class="no-results">No congregations match the current filters. <button type="button" class="text-button" data-show-roster>Show all congregations</button></div>';

  bindUnassignButtons(els.congregationList);
  els.congregationList.querySelectorAll('[data-select]').forEach(checkbox => {
    checkbox.addEventListener('click', event => event.stopPropagation());
    checkbox.addEventListener('change', () => {
      selectionRevision++;
      if (checkbox.checked) selectedCongregations.add(checkbox.dataset.select);
      else selectedCongregations.delete(checkbox.dataset.select);
      checkbox.closest('.congregation-row')?.classList.toggle('selected', checkbox.checked);
      renderSelectionControls();
      locationUi?.selectionChanged(checkbox.dataset.select,checkbox.checked);
    });
  });

  els.congregationList.querySelectorAll('[data-congregation]').forEach(row => {
    row.addEventListener('click', event => {
      if (event.target.closest('input,button,a,select,.spot-options')) return;
      const id = row.dataset.congregation;
      locationUi?.select(id,true);
    });
  });

  els.congregationList.querySelectorAll('[data-open-home]').forEach(button=>button.addEventListener('click',()=>locationUi?.select(button.dataset.openHome,true)));
  els.congregationList.querySelectorAll('[data-edit-home]').forEach(button=>button.addEventListener('click',()=>locationUi?.edit(button.dataset.editHome)));
  renderStats();
  renderSelectionControls();
  locationUi?.render();
}

function renderAll() {
  if(focusedMeetingPointId&&!locations.some(p=>p.id===focusedMeetingPointId)){focusedMeetingPointId='';els.meetingFilter.value='all';}
  renderCongregationList();
  renderMeetingPointList();
  renderSelectedMeetingPoint();
  syncMarkers();
  renderMeetingFocus();
  updateTravelRegister();
  renderAssignmentReport();
  hostingPlanner?.update();
  if(publicReady&&hostingPlanner)void refreshRoutes();
}

async function assignSelected() {
  if(assignmentBusy)return;
  if(!isAdmin()){openLogin();return;}
  if(!publicReady){toast('Wait for shared assignment data before saving.',true);return;}
  const destination=locations.find(p=>p.id===els.assignmentDestination.value);
  const selected=CONGREGATIONS.filter(c=>selectedCongregations.has(c.id));
  if(!destination||!selected.length){toast('Select congregations and a meeting point first.',true);return;}
  const revision=selectionRevision;
  assignmentBusy=true;renderSelectionControls();
  try{
    await requireEligible(selected,destination);
    if(!isAdmin()||!publicReady)throw Error('Sign in and wait for shared data before saving.');
    const batch=writeBatch(db),updates=[];
    for(const congregation of selected){const data={recordType:'congregation-assignment',meetingPointId:destination.id,meetingPointLabel:markerLabel(destination),meetingPointName:destination.name,meetingPointAddress:destination.address||'',meetingPointType:destination.locationType,assigned:true,updatedByEmail:currentUser.email,updatedAt:serverTimestamp(),congregationId:congregation.id,congregationName:congregation.name,sourceName:congregation.sourceName,homeAddress:resolveHome(congregation).address};batch.set(doc(db,'halls',assignmentDocumentId(congregation.id)),data,{merge:true});updates.push([congregation.id,data]);}
    await batch.commit();
    for(const [id,data]of updates){assignments.set(id,data);if(revision===selectionRevision){selectedCongregations.delete(id);revealedCongregations.delete(id);}}
    if(revision===selectionRevision){selectedMeetingPointId=destination.id;travelOverridePointId='';}
    toast(selected.length+' congregation'+(selected.length===1?'':'s')+' assigned to '+destination.name+'.');
  }catch(error){toast(friendlyError(error),true);}finally{assignmentBusy=false;renderAll();}
}

async function clearSelectedAssignments() {
  if(assignmentBusy)return;
  if (!isAdmin()) {
    openLogin();
    return;
  }
  if(!publicReady){toast('Wait for shared assignment data before clearing assignments.',true);return;}
  const selected = CONGREGATIONS.filter(congregation => selectedCongregations.has(congregation.id));
  const assignedSelected = selected.filter(congregation => assignmentFor(congregation.id));
  if (!assignedSelected.length) {
    toast('None of the selected congregations currently has an assignment.', true);
    return;
  }

  if (!confirm(`Clear the meeting-point assignment for ${assignedSelected.length} congregation${assignedSelected.length === 1 ? '' : 's'}?`)) return;

  const beforeClear=assignedSelected.map(c=>assignmentFor(c.id)?.meetingPointId);
  const batch = writeBatch(db);
  for (const congregation of assignedSelected) {
    batch.delete(doc(db, 'halls', assignmentDocumentId(congregation.id)));
  }

  assignmentBusy=true;renderSelectionControls();
  els.unassignSelectedButton.disabled = true;
  els.unassignSelectedButton.textContent = 'Clearing…';
  try {
    await batch.commit();
    for(const c of assignedSelected){assignments.delete(c.id);selectedCongregations.delete(c.id);revealedCongregations.delete(c.id);}
    assignedSelected.forEach((c,i)=>els.rememberSpot?.(c.id,beforeClear[i]));
    els.afterClear?.(assignedSelected[0],beforeClear[0]);
    toast(`${assignedSelected.length} congregation assignment${assignedSelected.length === 1 ? '' : 's'} cleared.`);
  } catch (error) {
    toast(friendlyError(error), true);
  } finally {
    assignmentBusy=false;els.unassignSelectedButton.textContent = 'Unassign Selected';
    renderAll();
  }
}

function selectAllShown() {
  if (!isAdmin()) {
    openLogin();
    return;
  }
  for (const congregation of filteredCongregations()) if(!selectedMeetingPointId||canAssignTravel(driveState(congregation,selectedMeetingPointId),selectedMeetingPointId)) selectedCongregations.add(congregation.id);
  renderCongregationList();
}

function clearSelection() {
  travelOverridePointId='';selectionRevision++;
  revealedCongregations.clear();selectedCongregations.clear();
  locationUi?.clearSelection();
  renderCongregationList();
}

function exitSelection(){
  travelOverridePointId='';selectionRevision++;
  selectedMeetingPointId='';nearestMeetingPointId='';focusedMeetingPointId='';serviceDayFocus='';
  revealedCongregations.clear();selectedCongregations.clear();
  els.assignmentDestination.value='';els.meetingFilter.value='all';
  routeRegister.meeting('');
  map?.stop?.();map?.closePopup?.();
  // Leaflet's map.closeTooltip requires a specific overlay. Dismiss it on its owner.
  map?.eachLayer?.(layer=>{if(layer.getTooltip?.())layer.closeTooltip?.();});
  locationUi?.clearSelection();
  renderAll();
}

function handleSelectionEscape(event){
  if(event.key!=='Escape'||event.defaultPrevented||event.isComposing||event.repeat)return;
  if (document.querySelector?.('dialog.meeting-print[open]')||event.target?.closest?.('.convention-navigation, #roster dialog, .location-review-dialog')) return;
  if(els.loginModal.classList.contains('open')){
    event.preventDefault();closeLogin();els.loginButton.focus();return;
  }
  if(locationUi?.dismissEditor()){
    event.preventDefault();return;
  }
  event.preventDefault();
  if (event.target === els.searchInput && els.searchInput?.value) {
    els.searchInput.value = '';
    renderCongregationList();
    return;
  }
  exitSelection();
  document.getElementById('map').focus({preventScroll:true});
}

function updateAuthUi() {
  const admin = isAdmin();
  els.loginButton.hidden = Boolean(currentUser);
  els.signOutButton.hidden = !currentUser;
  els.adminControls.hidden = !admin;
  els.signedOutNote.hidden = admin;

  if (currentUser && !admin) {
    els.signedOutNote.hidden = false;
    els.signedOutNote.textContent = `Signed in as ${currentUser.email}. This account has view-only access.`;
  } else if (!currentUser) {
    els.signedOutNote.textContent = 'Sign in to select congregations and save meeting-point assignments.';
  }

  if (!admin) selectedCongregations.clear();
  renderCongregationList();
}

function openLogin() {
  els.loginModal.classList.add('open');
  setTimeout(() => els.loginPassword.focus(), 50);
}

function closeLogin() {
  els.loginModal.classList.remove('open');
}

function subscribeToPublicData() {
  if (assignmentsUnsubscribe) assignmentsUnsubscribe();
  assignmentsUnsubscribe = onSnapshot(collection(db, 'halls'), {includeMetadataChanges:true}, snapshot => {
    publicLocationData.clear();
    assignments.clear();
    addressProfiles.clear();serviceDayProfiles.clear();participationRecords.clear();languageProfiles.clear();
    publicReady=!snapshot.metadata.fromCache&&!snapshot.metadata.hasPendingWrites;
    reportDataLoaded=reportDataLoaded||publicReady||!snapshot.empty;
    reportDataError='';

    snapshot.forEach(item => {
      const data = item.data().recordType?item.data():withMeetingStatus(item.id,item.data());
      if (data.recordType === languageType && rosterById.has(data.congregationId)) languageProfiles.set(data.congregationId, data);
      else if(data.recordType===PARTICIPATION_TYPE){participationRecords.set(item.id,data);}
      else if(data.recordType===SERVICE_DAYS_TYPE&&data.congregationId){serviceDayProfiles.set(String(data.congregationId),data);}
      else if (data.recordType === 'congregation-assignment' && data.congregationId) {
        assignments.set(String(data.congregationId), { id: item.id, ...data });
      } else if(data.recordType==='congregation-address' && data.congregationId){
        addressProfiles.set(String(data.congregationId),data);
      } else {
        publicLocationData.set(item.id, data);
      }
    });

    document.getElementById('sharedDataStatus').textContent=snapshot.metadata.fromCache?'Showing cached shared data. Reconnect before saving changes.':'Shared assignments and address edits are up to date.';
    rebuildLocations();
    renderAll();
    if(selectedMeetingPointId)void loadDrives(selectedMeetingPointId);
  }, error => {
    publicReady=false;locationUi?.render();hostingPlanner?.update();
    reportDataError='Saved assignments and service days could not load. Refresh to retry before exporting a report.';
    renderAssignmentReport();
    document.getElementById('sharedDataStatus').textContent='Shared data could not load. Saved assignments and address edits may be unavailable. Refresh to retry.';
    toast(`Assignment information could not be loaded: ${friendlyError(error)}`, true);
  });
}

async function loadRailMeetingPoints(){
 if(railLoading)return;railLoading=true;document.getElementById('retryRailMeetingPoints').disabled=true;
 document.getElementById('railMeetingStatus').textContent='Loading rail station meeting points…';
 try{railLocations=railMeetingPoints(await loadRail());rebuildLocations();renderAll();if(selectedMeetingPointId)void loadDrives(selectedMeetingPointId);document.getElementById('railMeetingStatus').textContent=railLocations.length+' RTD rail stations shown. A station must be marked approved before receiving new assignments.';document.getElementById('retryRailMeetingPoints').hidden=true;}
 catch(error){document.getElementById('railMeetingStatus').textContent='Rail stations could not load. Your existing assignments are retained.';document.getElementById('retryRailMeetingPoints').hidden=false;}
 finally{railLoading=false;document.getElementById('retryRailMeetingPoints').disabled=false;renderAll();}
}
function restoreMap(fit=true){
 if(!map?.railOnly)return;
 map.railOnly=false;
 document.getElementById('restoreMap').hidden=true;
 document.getElementById('zoomRailPicks').setAttribute('aria-pressed','false');
 if(fit){
  exitSelection();
  const pts=locations.filter(p=>p.locationType!=='rail-station'||railPicks.some(r=>r.id===p.id));
  if(pts.length)map.fitBounds(pts.map(p=>[p.lat,p.lng]),{padding:[28,28],maxZoom:14});
 }else{syncMarkers();renderMeetingPointList();locationUi?.render();}
}
document.getElementById('restoreMap').addEventListener('click',()=>restoreMap());
document.getElementById('showAllHomes').addEventListener('click',()=>restoreMap(false),true);
document.getElementById('showRailMeetingPoints').addEventListener('change',()=>{restoreMap(false);syncMarkers();});
document.getElementById('meetingPointSearch').addEventListener('input',renderMeetingPointList);
document.getElementById('retryRailMeetingPoints').addEventListener('click',loadRailMeetingPoints);
mountMeetingListToggle(document.getElementById('toggleMeetingPointList'),document.getElementById('meetingPointListContent'));
mountMeetingRailFilter(document.getElementById('showRailMeetingList'),document.getElementById('railMeetingDetails'),renderMeetingPointList);
document.getElementById('serviceDayFilter').innerHTML='<option value="all">All service days</option><option value="unset">Service days not set</option>'+SERVICE_DAYS.map(d=>'<option>'+d+'</option>').join('');
document.getElementById('serviceDayFilter').addEventListener('change',renderCongregationList);
document.getElementById('showAssignedDirectory').addEventListener('change',()=>{revealedCongregations.clear();renderCongregationList();});

document.getElementById('mapAssignSelected').addEventListener('click',assignSelected);
document.getElementById('mapUnassignSelected').addEventListener('click',clearSelectedAssignments);
document.getElementById('mapClearSelection').addEventListener('click',clearSelection);
document.getElementById('clearNearestSort').addEventListener('click',()=>{nearestMeetingPointId='';renderCongregationList();});
document.getElementById('addressFilter').addEventListener('change',renderCongregationList);
function jumpToAssignmentTool(id) {
  const section = document.getElementById(id);
  if (!section) return;
  const details = section.querySelector(':scope > details');
  if (details && id !== 'directory') details.open = true;
  if (id === 'meetingPoints' && document.getElementById('meetingPointListContent').hidden) {
    document.getElementById('toggleMeetingPointList').click();
  }
  if (id === 'expectedDelegatesTitle') {
    const toggle = document.querySelector('[data-hp-days-toggle]');
    if (toggle?.getAttribute('aria-expanded') === 'false') toggle.click();
  }
  const focus = id === 'directory' ? els.searchInput : section;
  if (focus === section && !section.hasAttribute('tabindex')) section.tabIndex = -1;
  focus.focus({preventScroll:true});
  section.scrollIntoView({block:'start'});
}
const actionLayout = window.matchMedia('(max-width: 1100px)');
const sizeActions = () => { document.getElementById('assignmentActions').open = !actionLayout.matches; };
sizeActions();
actionLayout.addEventListener?.('change', sizeActions);

document.getElementById('assignmentTool').addEventListener('change', event => {
  const id = event.target.value;
  event.target.value = '';
  if (id) jumpToAssignmentTool(id);
});
document.querySelector('.assignment-shortcuts').addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (location.hash !== link.hash) history.pushState(null, '', link.hash);
  jumpToAssignmentTool(link.hash.slice(1));
});
els.congregationList.addEventListener('click',e=>{
  if(!e.target.closest('[data-show-roster]'))return;
  document.getElementById('showAssignedDirectory').checked=true;
  document.getElementById('clearDirectoryFilters').click();
});
document.getElementById('clearDirectoryFilters').addEventListener('click', () => {
  els.searchInput.value = '';
  document.querySelectorAll('#directoryFilters select').forEach(field => field.value = 'all');
  nearestMeetingPointId = '';
  clearMeetingFocus();
  els.congregationList.scrollTop = 0;
  els.searchInput.focus({preventScroll:true});
});
els.searchInput.addEventListener('input', () => {
  renderCongregationList();
  els.congregationList.scrollTop = 0;
});
document.getElementById('directoryFilters').addEventListener('change', () => {
  els.congregationList.scrollTop = 0;
});
const initialSearch = new URLSearchParams(location.search).get('find');
if (initialSearch) els.searchInput.value = initialSearch;
document.getElementById('planningRoleFilter').addEventListener('change', renderCongregationList);
els.statusFilter.addEventListener('change', renderCongregationList);
els.meetingFilter.addEventListener('change', () => {
  const value = els.meetingFilter.value;
  if (value !== 'all' && value !== 'unassigned'){focusMeetingPoint(value,false);return;}
  focusedMeetingPointId='';
  renderAll();
});
els.assignmentDestination.addEventListener('change', () => {
  const value = els.assignmentDestination.value;
  if (value) selectMeetingPoint(value, true);
  renderSelectionControls();
});
els.selectAllShownButton.addEventListener('click', selectAllShown);
els.clearSelectionButton.addEventListener('click', clearSelection);
els.assignSelectedButton.addEventListener('click', assignSelected);
els.unassignSelectedButton.addEventListener('click', clearSelectedAssignments);
els.filterToPointButton.addEventListener('click',()=>focusMeetingPoint());
els.loginButton.addEventListener('click', openLogin);
document.getElementById('cancelLogin').addEventListener('click', closeLogin);
els.loginModal.addEventListener('click', event => {
  if (event.target === els.loginModal) closeLogin();
});
els.loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  try {
    await signInWithEmailAndPassword(auth, els.loginEmail.value.trim(), els.loginPassword.value);
    els.loginPassword.value = '';
    closeLogin();
    toast('Signed in.');
  } catch (error) {
    toast(friendlyError(error), true);
  }
});
document.getElementById('resetPassword').addEventListener('click', async () => {
  try {
    await sendPasswordResetEmail(auth, els.loginEmail.value.trim() || ADMIN_EMAIL);
    toast('Password reset email sent.');
  } catch (error) {
    toast(friendlyError(error), true);
  }
});
els.signOutButton.addEventListener('click', async () => {
  await signOut(auth);
  toast('Signed out.');
});

initMap();
document.getElementById('zoomRailPicks').addEventListener('click',()=>map?.railOnly?restoreMap():focusRail());
document.getElementById('editRailPicks').addEventListener('click',()=>{const d=document.getElementById('railSpots');if(d)d.open=true;});
mountTravelAreas(document.getElementById('travelAreasCard'),{map});
participationUi=mountParticipation(document.getElementById('participationCard'),{save:saveParticipation,remove:removeParticipation,meetingName:id=>assignmentFor(id)?.meetingPointName||''});
document.getElementById('resetAllAssignments').addEventListener('click',resetAllAssignments);
document.getElementById('directoryHostingLink').addEventListener('click',event=>{
 event.preventDefault();jumpToAssignmentTool('dailyHosting');
});
document.getElementById('directoryLocationReview').addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button)return;
  try{
    hostingPlanner.reviewProposedLocations(viewPlan,document.getElementById('directorySchedule').value,button.hasAttribute('data-return-all'),toast);
  }catch(error){toast(error.message,true);}
});
document.addEventListener('click',event=>{
 const decision=event.target.closest('[data-decision]');
 if(decision){
   try{
     const message=hostingPlanner.reviewLocation(decision.dataset.decision,viewPlan,document.getElementById('directorySchedule').value);
     if(message)toast(message);
   }catch(error){toast(error.message,true);}
   return;
 }
 const stop=event.target.closest('[data-stop-map]');
 if(stop){
  focusMeetingPoint(stop.dataset.stopMap);
  if(stop.dataset.stopHome)locationUi?.select(stop.dataset.stopHome,true);
 }
});
els.spotCard=c=>{
 const expanded=spotId===c.id;
 const label=c.planningRole==='volunteer-only'?'Backup meeting options':'Suggest meeting spots';
 return '<button class="text-button spot-toggle" type="button" data-spots="'+escapeHtml(c.id)+'" aria-expanded="'+expanded+'">'+(expanded?'Hide suggestions':label)+'</button>'+
  (expanded?suggestions({plan:viewPlan,data:hostingData(),c:withDrive(c),former:formerSpot.get(c.id),saved:assignmentFor(c.id)?.meetingPointId,
   stops:scheduleFor(c.id),days:serviceDaysFor(c.id),size:viewPlan?.hostCapacity||50}):'');
};
els.rememberSpot=(id,site)=>formerSpot.set(id,site);
function showAlternatives(c,old){
 els.rememberSpot(c.id,old);spotId=c.id;revealedCongregations.add(c.id);
 focusedMeetingPointId='';els.searchInput.value='';
 for(const id of ['planningRoleFilter','meetingFilter','statusFilter','serviceDayFilter','addressFilter'])document.getElementById(id).value='all';
 const panel=document.getElementById('meetingDayPanel');panel.hidden=true;delete panel.dataset.site;
 requestAnimationFrame(()=>els.congregationList.querySelector('[data-spots][aria-expanded="true"]')?.scrollIntoView({block:'center'}));
}
els.afterClear=showAlternatives;
const useRoot=document.getElementById('locationUse');
let backupDay='';
function drawBackup(){
 const box=document.getElementById('backupSpots');
 if(!box)return;
 box.innerHTML=backupMarkup(viewPlan,hostingData(),backupDay)||'<summary>Backup meeting spots</summary><p>Choose a daily schedule in the directory to compare unused halls by date.</p>';
}
useRoot.addEventListener('change',e=>{
 if(e.target.matches('[data-backup-day]')){backupDay=e.target.value;drawBackup();useRoot.querySelector('[data-backup-day]')?.focus({preventScroll:true});}
});
document.addEventListener('click',e=>{
 const trigger=e.target.closest('[data-spots]'),preview=e.target.closest('[data-spot-map]');
 if(trigger){
  const inList=trigger.closest('#congregationList'),id=trigger.dataset.spots;
  spotId=id===spotId?'':id;
  renderCongregationList();
  const next=(inList?els.congregationList:document.getElementById('congregationDetail')).querySelector('[data-spots="'+CSS.escape(id)+'"]');
  next?.focus({preventScroll:true});next?.scrollIntoView({block:'nearest'});
 }else if(preview){
  if(focusedMeetingPointId)clearMeetingFocus();
  locationUi?.select(preview.dataset.spotHome,false);
  selectMeetingPoint(preview.dataset.spotMap,true,true);
  document.getElementById('map').scrollIntoView({block:'center'});
 }else if(e.target.closest('a[href="#backupSpots"]')){
  const box=document.getElementById('backupSpots');if(box)box.open=true;
 }
});
let useKey='',useView=null;
els.drawLocationUse=()=>{
 const points=viewPlan && publicReady?locations.map(p=>withMeetingStatus(p.id,{...p,...publicLocationData.get(String(p.id)),id:String(p.id)})):[];
 const key=JSON.stringify([viewPlan,publicReady,points.map(p=>[p.id,p.name,p.address,p.busStatus])]);
 if(key===useKey)return useView;
 useKey=key;
 useView=publicReady ? locationUse(viewPlan,points) : null;
 const keepOpen=useRoot.querySelector('#backupSpots')?.open;
 renderUse(useRoot,useView);
 const backup=document.createElement('details');backup.id='backupSpots';backup.open=!!keepOpen;
 useRoot.querySelector('h2').closest('header')?.after(backup);
 if(!backup.isConnected)useRoot.append(backup);
 drawBackup();
 const link=document.getElementById('useLink');
 link.hidden=!useView;
 if(useView)link.textContent=(useView.unused+useView.partial)+' locations missing service dates · Review';
 return useView;
};
useRoot.addEventListener('click',event=>{
 const btn=event.target.closest('button');
 if(!btn||!viewPlan||!publicReady)return;
 if(btn.hasAttribute('data-use-site')){
  if(focusedMeetingPointId)clearMeetingFocus();
  selectMeetingPoint(btn.dataset.useSite,true);
  if(!window.matchMedia('(max-width:820px)').matches)document.getElementById('map').scrollIntoView({block:'center'});
 }else if(btn.hasAttribute('data-use-print')){
  const data=hostingData();
  printSchedule(document,hostingReport(viewPlan,data),dateLabel,data,{useOnly:true});
 }else if(btn.hasAttribute('data-use-excel'))exportSchedule(viewPlan,true,btn);
});
document.getElementById('schedulePrint').addEventListener('click',()=>{
 if(!publicReady)return toast('Wait for meeting points and hall pins to load.',true);
 if(viewPlan){const data=hostingData();printSchedule(document,hostingReport(viewPlan,data),dateLabel,data);}
});
// Transfer only the visible rail groups. The planner reviews a copy and never writes to the shared plan.
document.getElementById('openRailPlanner')?.addEventListener('click',()=>{
  const plan=viewPlan||hostingPlanner?.getPlan();
  const slots=(plan?.slots||[]).filter(s=>/^rtd-\d+$/.test(s.meetingPointId));
  if(!slots.length){toast('Open a Daily Hosting plan with rail groups first, or choose Rail planner in the main menu for the reference map.',true);return;}
  try{
    const copy={version:1,days:[],slots,railStops:plan.railStops??railPicks};
    sessionStorage.setItem('denver27.rail-transfer',JSON.stringify(copy));
    location.assign('../rail-planner/#assignments');
  }catch{toast('Could not open the rail copy. Export a Daily Hosting backup and use Import plan in Rail planner.',true);}
});
function printLocationMaps(railMode=''){
 try{
  const data=hostingData();
  if(!data.ready)throw Error('Wait for meeting points and hall pins to load.');
  const options={maps:true,siteId:focusedMeetingPointId,railOnly:railMode==='rail'||!!map?.railOnly,selectedStops:railPicks,railMode};
  if(viewPlan)printSchedule(document,hostingReport(viewPlan,data),dateLabel,data,options);
  else openPrintPreview(document,currentAssignmentReport(),data,dateLabel,null,options);
 }catch(error){toast(error.message,true);}
}
document.getElementById('locationMaps').addEventListener('click',()=>printLocationMaps());
document.getElementById('printRailSelected').addEventListener('click',()=>printLocationMaps('rail'));
document.getElementById('printRailAll').addEventListener('click',()=>printLocationMaps('rail-all'));
document.getElementById('printRailAlternatives').addEventListener('click',()=>printLocationMaps('rail-alternatives'));
document.getElementById('printRailNetwork').addEventListener('click',()=>printLocationMaps('rail-network'));
async function exportSchedule(plan,full,button){
 if(!plan)return;
 if(!publicReady)return toast('Wait for meeting points and hall pins to load.',true);
 const title=button.textContent;
 button.disabled=true;button.textContent='Preparing Excel…';
 try{
  const snapshot=structuredClone(plan);
  const data=hostingData();
  if(!full){
   // Join the existing route queue before exporting, even immediately after sign-in.
   await cccRoutes.ensure(data.congregations.map(c=>c.home));
   if(!publicReady||!canView('assignments'))throw Error('Reload the schedule and try again.');
   for(const c of data.congregations)c.centerDrive=cccRoutes.label(c.home);
  }
  const sheets=full?hostingSheets(snapshot,data):[simpleScheduleSheet(hostingReport(snapshot,data))];
  const bytes=workbookBytes(sheets),a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download=full?'Denver-2027-Daily-Field-Service-Hosting.xlsx':'Denver_2027_Meeting_Schedule.xlsx';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  if(!full)toast('Schedule ready. Each group counts once. The 70-delegate estimate uses 140 eligible publishers. Confirm turnout and location limits.');
 }catch(error){toast('Excel export failed. '+error.message,true);}
 finally{button.textContent=title;button.disabled=false;}
}
document.getElementById('scheduleExcel').addEventListener('click',event=>exportSchedule(viewPlan,false,event.currentTarget));
parkingUi=mountNearbyParking({root:document.getElementById('nearbyParking'),map,toggle:document.getElementById('showNearbyParking')});
const pairPanel=document.getElementById('pairSpotlight');
pairPanel.addEventListener('click',e=>{if(e.target.closest('[data-end-pair]'))exitSelection();});
function highlightPair(c,home,stops){
 showPair(pairPanel,c,home,stops,escapeHtml);
 if(!map)return;
 const ids=stops.map(s=>s.id);
 const previous=[...(map.pairedSites?.keys()||[])];
 map.getContainer().classList.toggle('pair-view',Boolean(c));
 if(ids.length===previous.length&&ids.every((id,i)=>id===previous[i]))return;
 map.pairedSites=new Map(ids.map((id,i)=>[id,i+1]));
 syncMarkers();
}
locationUi=initCongregationLocations({map,highlightPair,congregations:CONGREGATIONS,source:CONGREGATION_SOURCE,getLocations:()=>locations,getAddressPoints:()=>[...locations,...HOME_POINTS],resolveHome,saveLanguage,getProfile:id=>addressProfiles.get(id),getAssignment:assignmentFor,getSchedule:scheduleFor,scheduleMarkup,getStatuses:()=>publicLocationData,isReady:()=>publicReady,isApproved:approvedDestination,isAdmin,openLogin,refresh:renderAll,getVisible:()=>filteredCongregations({forMap:true}),mapSelect:selectFromMap,getSelected:()=>selectedCongregations,onCongregationSelected:id=>{selectionRevision++;serviceDayFocus=id;renderServiceDays();},getMeetingPoint:()=>selectedMeetingPointId,getFocusedMeetingPoint:()=>focusedMeetingPointId,clearMeetingFocus,driveState,canAssignTravel,travelOverrideEnabled,setTravelOverride,mapTravelState,loadDrives,saveAddress,saveAssignment,unassignCongregation,onUnassigned:showAlternatives,spotCard:els.spotCard,restoreMap:()=>restoreMap(false),escapeHtml,toast,selectMeetingPoint});
// Capture Escape before Leaflet consumes it while the map has keyboard focus.
document.addEventListener('keydown',handleSelectionEscape,true);
populateMeetingPointOptions();
renderAll();
void loadRailMeetingPoints();
if (location.hash === '#directory') jumpToAssignmentTool('directory');

try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  await setPersistence(auth, browserLocalPersistence);
  hostingPlanner=initHostingPlanner({root:document.getElementById('dailyHosting'),auth,db,getData:hostingData,exportSchedule,onRosterChange:follow=>rosterUi?.refresh(follow),onPicks:updateRailPicks,focusRail,retryRoutes:()=>refreshRoutes(true),prepareRoutes:async()=>{await refreshRoutes();return c=>({...c,name:withBand(withDrive(c))});},showMeeting:id=>{selectMeetingPoint(id,true);document.getElementById('map').scrollIntoView({behavior:'smooth',block:'center'});},showCongregation:id=>{locationUi?.select(id,true);document.getElementById('map').scrollIntoView({behavior:'smooth',block:'center'});}});
  // This record type has no delegated access section in Firestore. The public
  // halls feed, local drafts and hosting reports never receive private fields.
  const privateRef=doc(db,'reviews','private-congregation-directory-v1');
  const authorized=uid=>Boolean(uid&&isOwner()&&uid===auth.currentUser?.uid);
  rosterUi=mountRoster({root:document.getElementById('roster'),esc:escapeHtml,getData:hostingData,getPlan:()=>hostingPlanner.getPlan(),getShared:()=>hostingPlanner.getRosterPlans(),authorized,
    picker:document.getElementById('directorySchedule'),onSchedule:displaySchedule,
    read:async()=> (await getDocFromServer(privateRef)).data(),
    save:(uid,payload,revision)=>runTransaction(db,async tx=>{
      if(!authorized(uid))throw Error('Sign in with the main account.');
      const previous=await tx.get(privateRef);
      if(!authorized(uid)||(previous.exists()?(previous.data().recordType!==payload.recordType||previous.data().revision!==revision):revision!==0))throw Error('Reload the directory.');
      tx.set(privateRef,{...payload,updatedAt:serverTimestamp()});
    })
  });
  if (location.hash === '#roster') jumpToAssignmentTool('roster');
  if (location.hash === '#locationUse') jumpToAssignmentTool('locationUse');
  if (location.hash === '#dailyHosting') jumpToAssignmentTool('dailyHosting');
  registerScenarioContext('assignments',{
   getData:hostingData,getSelectedIds:()=>[...selectedCongregations],getHostingPlan:()=>hostingPlanner.getPlan(),
   useHostingPlan:plan=>{hostingPlanner.applyScenarioPlan(plan);document.getElementById('dailyHosting').scrollIntoView({behavior:'smooth',block:'start'});},
   stageAssignments:(ids,pointId,allowOver)=>{
    if(assignmentBusy||!isAdmin()||!publicReady)throw Error('Current shared data and assignment edit access are required.');
    const point=locations.find(p=>p.id===String(pointId));
    if(!point||!approvedDestination(point))throw Error('This meeting point is no longer approved.');
    if(!ids.length||ids.some(id=>!CONGREGATIONS.some(c=>c.id===id)))throw Error('Choose current congregations.');
    selectedCongregations.clear();for(const id of ids){selectedCongregations.add(id);revealedCongregations.add(id);}
    clearMeetingFocus();selectMeetingPoint(pointId,true);setTravelOverride(pointId,allowOver);renderAll();
    document.getElementById('map').scrollIntoView({behavior:'smooth',block:'center'});
   }
  });
  observeSiteAccess(auth, user => {
    travelOverridePointId='';currentUser = user;
    void rosterUi.setOwner(isOwner()?user?.uid||'':'');
    updateAuthUi();subscribeTravelRegister();void checkServiceDaysAccess();void checkParticipationAccess();
  });
  subscribeToPublicData();
} catch (error) {
  reportDataError='Shared data could not connect. Refresh to retry before exporting a report.';
  renderAssignmentReport();
  toast(`Firebase could not initialize: ${friendlyError(error)}`, true);
}


async function saveAddress(congregation,values,version){
  if(!isAdmin()||!db||!publicReady)throw Error('Sign in and wait for shared data before saving.');
  const payload={...addressPayload(congregation,values.address,values.lat,values.lng),pinSource:values.pinSource||'Administrator-confirmed address pin'};
  const ref=doc(db,'halls','congregation-address-'+congregation.id.toLowerCase());
  await runTransaction(db,async transaction=>{
    const snap=await transaction.get(ref),current=snap.exists()?snap.data():{};
    if((current.addressVersion||0)!==version)throw Error('This address was changed elsewhere. Close and reopen the editor to review the latest address.');
    transaction.set(ref,{...payload,addressVersion:version+1,updatedAt:serverTimestamp(),updatedByEmail:currentUser.email},{merge:true});
  });
  // The confirmed write is immediately available to the map, even before a later snapshot.
  addressProfiles.set(congregation.id,{...payload,addressVersion:version+1});
  renderAll();
  if(selectedMeetingPointId)void loadDrives(selectedMeetingPointId);
}
async function unassignCongregation(congregation){
  if(!isAdmin()||!db||!publicReady)throw Error('Sign in and wait for shared data before unassigning.');
  const expected=assignmentFor(congregation.id);
  if(!expected)return;
  const ref=doc(db,'halls',assignmentDocumentId(congregation.id));
  await runTransaction(db,async transaction=>{
    const snap=await transaction.get(ref);
    if(!snap.exists())return;
    const current=snap.data();
    if(current.recordType!=='congregation-assignment'||String(current.congregationId)!==String(congregation.id))throw Error('This record is not a congregation assignment. Refresh the page before trying again.');
    if(String(current.meetingPointId||'')!==String(expected.meetingPointId||''))throw Error('This congregation was assigned to another meeting point elsewhere. Review its current assignment before unassigning.');
    transaction.delete(ref);
  });
  // Delete only this assignment. Addresses, map pins, and meeting locations stay intact.
  if(assignmentFor(congregation.id)===expected)assignments.delete(String(congregation.id));
  selectedCongregations.delete(congregation.id);
}
async function saveAssignment(congregation,pointId){
  if(!isAdmin()||!db||!publicReady)throw Error('Sign in and wait for shared data before saving.');
  const revision=selectionRevision;
  const destination=locations.find(p=>p.id===pointId);if(!destination)throw Error('Choose an available meeting point.');
  await requireEligible([congregation],destination);
  if(!isAdmin()||!db||!publicReady)throw Error('Sign in and wait for shared data before saving.');
  if(!approvedDestination(destination))throw Error('This meeting point is no longer approved.');
  const batch=writeBatch(db);
  batch.set(doc(db,'halls',assignmentDocumentId(congregation.id)),{recordType:'congregation-assignment',meetingPointId:destination.id,meetingPointLabel:markerLabel(destination),meetingPointName:destination.name,meetingPointAddress:destination.address||'',meetingPointType:destination.locationType,assigned:true,congregationId:congregation.id,congregationName:congregation.name,sourceName:congregation.sourceName,homeAddress:resolveHome(congregation).address,updatedByEmail:currentUser.email,updatedAt:serverTimestamp()},{merge:true});
  await batch.commit();
  assignments.set(congregation.id,{meetingPointId:destination.id,meetingPointName:destination.name,meetingPointAddress:destination.address||''});if(revision===selectionRevision){selectedCongregations.delete(congregation.id);revealedCongregations.delete(congregation.id);travelOverridePointId='';}renderAll();
}

document.getElementById('retryDriveTimes').addEventListener('click',()=>{if(selectedMeetingPointId)void loadDrives(selectedMeetingPointId,true);else void loadMeetingCoverage(true);});
document.getElementById('showSelectedHomes').addEventListener('click',()=>locationUi?.fitSelected());
document.getElementById('exportAssignments').addEventListener('click',async()=>{
  if(excelExportBusy)return;
  const button=document.getElementById('exportAssignments');excelExportBusy=true;updateReportExportButtons();button.textContent='Preparing Excel…';
  try{
    reportExportFactor();
    const point=locations.find(p=>p.id===selectedMeetingPointId);
    await loadDrives(selectedMeetingPointId);
    await prepareAssignmentDrives({congregations:CONGREGATIONS,locations,assignmentFor,resolveHome,drives,onProgress:(done,total)=>{button.textContent='Checking assigned travel '+done+' / '+total+'…';}});
    const tagged=await hostingPlanner?.prepareRoutes?.()??(c=>c);
    const delegatesPerCongregation=reportExportFactor();
    downloadAssignmentWorkbook({congregations:CONGREGATIONS.map(tagged),visible:filteredCongregations().map(tagged),selected:selectedCongregations,locations,resolveHome,assignmentFor,driveState,point,serviceDaysFor,hostingCoverage:hostingPlanner?.getCoverageSheet(),locationUseSheet:hostingPlanner?.getUseSheet?.(),sharedReady:publicReady,delegatesPerCongregation});
    toast('Excel export ready. By meeting location lists each location, its congregations, driving time and road miles. Overview has the charts; edit C5 there to adjust delegates.');
  }catch(error){toast('Excel export failed: '+error.message,true);}finally{excelExportBusy=false;updateReportExportButtons();button.textContent='Export Excel';}
});

document.getElementById('exportAssignmentPdf').addEventListener('click',async()=>{
  if(pdfExportBusy)return;
  const button=document.getElementById('exportAssignmentPdf');
  try{
    const report=currentAssignmentReport(reportExportFactor());
    pdfExportBusy=true;updateReportExportButtons();button.textContent='Preparing PDF…';
    await printAssignmentReport(report);
    toast('Report opened. Choose Save as PDF in the print dialog; the report also has a Print / Save PDF button.');
  }catch(error){toast('PDF report could not open: '+error.message,true);}finally{pdfExportBusy=false;updateReportExportButtons();button.textContent=document.getElementById('schedulePrint').hidden?'Print / Save PDF':'Manual map PDF';}
});



function renderParticipation(){
 participationUi?.update({congregations:CONGREGATIONS,records:participationRecords,canEdit:isAdmin()&&(isOwner()||participationSupported),ready:publicReady,focus:serviceDayFocus||[...selectedCongregations][0]||''});
}
async function checkParticipationAccess(){
 const user=currentUser?.uid;participationSupported=false;renderParticipation();if(!db||!isAdmin()||isOwner())return;
 try{await getDocFromServer(doc(db,'siteAccessCapabilities','participationV1'));if(currentUser?.uid===user)participationSupported=true;}catch{}
 renderParticipation();
}
function participationAccess(){if(!isAdmin()||!(isOwner()||participationSupported)||!publicReady)throw Error('Sign in with attendance edit access and wait for current data.');}
async function saveParticipation(record,expected){
 participationAccess();const user=currentUser?.uid,c=CONGREGATIONS.find(c=>c.id===record.congregationId),payload=participationPayload(c,record),id=participationId(c.id,payload.date),ref=doc(db,'halls',id);let revision;
 await runTransaction(db,async tx=>{participationAccess();if(currentUser?.uid!==user)throw Error('Your sign-in changed.');const snap=await tx.get(ref),old=snap.exists()?snap.data():null;
  if(old&&(old.recordType!==PARTICIPATION_TYPE||old.congregationId!==c.id))throw Error('This record is not congregation attendance.');
  if(Boolean(old)!==Boolean(expected)||(old?.revision||0)!==(expected?.revision||0))throw Error('Attendance changed elsewhere. Select the date again to reload it.');
  revision=(old?.revision||0)+1;tx.set(ref,{...payload,revision,updatedByEmail:currentUser.email,updatedAt:serverTimestamp()});
 });participationRecords.set(id,{...payload,revision});renderParticipation();
}
async function removeParticipation(record){
 participationAccess();const user=currentUser?.uid,id=participationId(record.congregationId,record.date),ref=doc(db,'halls',id);
 await runTransaction(db,async tx=>{participationAccess();if(currentUser?.uid!==user)throw Error('Your sign-in changed.');const snap=await tx.get(ref);if(!snap.exists())return;const old=snap.data();
  if(old.recordType!==PARTICIPATION_TYPE||old.congregationId!==record.congregationId||old.revision!==record.revision)throw Error('Attendance changed elsewhere. Reload before removing it.');tx.delete(ref);
 });participationRecords.delete(id);renderParticipation();
}
async function resetAllAssignments(){
 if(assignmentBusy||!isOwner()||!publicReady)return;
 const output=document.getElementById('resetAssignmentStatus'),user=currentUser?.uid;let cleared=0;
 const check=()=>{if(!isOwner()||currentUser?.uid!==user)throw Error('Main account sign-in is required to clear all assignments.');};
 const fingerprint=data=>JSON.stringify(data,(_,value)=>value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b))):value);
 assignmentBusy=true;renderSelectionControls();output.textContent='Reading current assignments for backup…';
 try{
  check();const queryRef=query(collection(db,'halls'),where('recordType','==','congregation-assignment')),snapshot=await getDocsFromServer(queryRef);
  const records=assignmentResetRecords(snapshot.docs.map(d=>({id:d.id,data:d.data()})));
  if(!records.length){output.textContent='There are no meeting-point assignments to clear.';return;}
  check();const backup={type:'congregation-assignment-backup',version:1,createdAt:new Date().toISOString(),records};
  const url=URL.createObjectURL(new Blob([JSON.stringify(backup,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='Meeting-point-assignments-backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  if(!confirm('A backup download has been started. Keep that file before continuing. Clear ALL '+records.length+' meeting-point assignments? Congregations, addresses, contacts, service days and attendance stay saved.')){output.textContent='Reset cancelled. Assignments were not changed.';return;}
  output.textContent='Clearing '+records.length+' assignments…';
  await runTransaction(db,async tx=>{
   check();const snapshots=await Promise.all(records.map(r=>tx.get(doc(db,'halls',r.id))));check();
   for(let i=0;i<records.length;i++){const snap=snapshots[i];if(!snap.exists()||snap.data().recordType!=='congregation-assignment'||fingerprint(snap.data())!==fingerprint(records[i].data))throw Error('Assignments changed while the backup was being prepared. Nothing was cleared; run the reset again.');}
   for(const record of records)tx.delete(doc(db,'halls',record.id));
  });
  cleared=records.length;assignments.clear();selectedCongregations.clear();revealedCongregations.clear();exitSelection();
  const remaining=await getDocsFromServer(queryRef);output.textContent=records.length+' assignments cleared. '+(remaining.empty?'You can start assigning congregations again.':remaining.size+' assignments remain or were created elsewhere; refresh and review.');
 }catch(error){output.textContent=(cleared?cleared+' assignments cleared, but the final refresh failed: ':'Reset could not finish: ')+friendlyError(error);}finally{assignmentBusy=false;renderAll();}
}

