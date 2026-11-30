import {validPoint} from './location-model.mjs';
import {parseDenver} from '../routes/travel-plan.mjs';
export const AREA_MINUTES=[30,45,60];
export const AREA_ORIGINS=[
 {id:'ccc',name:'Colorado Convention Center',address:'700 14th St, Denver, CO 80202',lat:39.74248,lng:-104.99567,color:'#1764b3'},
 {id:'fairgrounds',name:'Douglas County Fairgrounds',address:'500 Fairgrounds Drive, Castle Rock, CO 80104',lat:39.3654756,lng:-104.8549477,color:'#ae4b08'},
 {id:'assembly',name:'Aurora Assembly Hall',address:'7400 S Oak Hill Way, Aurora, CO 80016',lat:39.5823249,lng:-104.6829749,color:'#8a37ad'}
];
export function rangeRequest(origin,minutes,{key,time=''}={}){
 if(!validPoint(origin?.lat,origin?.lng)||!AREA_MINUTES.includes(minutes))throw Error('Choose a valid origin and travel time.');
 if(!String(key||'').trim())throw Error('Enter a TomTom routing key, or save one in Travel Routes first.');
 const url=new URL(`https://api.tomtom.com/routing/1/calculateReachableRange/${origin.lat},${origin.lng}/json`);
 url.search=new URLSearchParams({key:key.trim(),timeBudgetInSec:String(minutes*60),routeType:'fastest',travelMode:'car',traffic:time?'true':'false',...(time?{departAt:parseDenver(time).toISOString()}:{})});return url.href;
}
export function rangeBoundary(data){
 const points=data?.reachableRange?.boundary;
 if(!Array.isArray(points)||points.length<3||points.some(p=>!validPoint(p.latitude,p.longitude)))throw Error('The routing service did not return a usable travel area.');
 return points.map(p=>[Number(p.latitude),Number(p.longitude)]);
}
export async function fetchTravelArea(origin,minutes,options,fetcher=fetch){
 const response=await fetcher(rangeRequest(origin,minutes,options),{signal:options.signal,credentials:'omit'});
 if(!response.ok)throw Error(response.status===401||response.status===403?'TomTom rejected the key or its Reachable Range access. Check the key and API access in your TomTom account.':response.status===429?'TomTom request limit reached. Wait and try again.':'Travel-area service unavailable. Try again.');
 return rangeBoundary(await response.json());
}
