import { hasPendingChanges } from './manual-save';
let waiting: ServiceWorkerRegistration | null = null;
export const pendingOfflineUpdate = () => waiting;
export function registerOfflineSupport(){
 if(!('serviceWorker' in navigator)||import.meta.env.DEV)return;
 window.addEventListener('load',()=>{
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`,{scope:import.meta.env.BASE_URL,updateViaCache:'none'}).then(registration=>{
   const announce=()=>{if(registration.waiting){waiting=registration;window.dispatchEvent(new CustomEvent('berry-update-ready',{detail:registration}));}};announce();
   registration.addEventListener('updatefound',()=>registration.installing?.addEventListener('statechange',announce));
   const warmUsed=(worker:ServiceWorker|null,entries:PerformanceEntry[]=performance.getEntriesByType('resource'))=>worker?.postMessage({type:'CACHE_USED_ASSETS',urls:entries.map(entry=>entry.name).filter(name=>{const url=new URL(name,location.href);return url.origin===location.origin&&url.pathname.startsWith(import.meta.env.BASE_URL+'assets/');})});
   void navigator.serviceWorker.ready.then(ready=>warmUsed(ready.active));
   if(typeof PerformanceObserver!=='undefined'){const observer=new PerformanceObserver(list=>warmUsed(navigator.serviceWorker.controller,list.getEntries()));observer.observe({type:'resource',buffered:true});}
   let refreshing=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{warmUsed(navigator.serviceWorker.controller);if(refreshing||hasPendingChanges()||sessionStorage.getItem('berry-activate-update')!=='true')return;refreshing=true;sessionStorage.removeItem('berry-activate-update');location.reload();});
  }).catch(()=>{/* The online application remains usable when offline installation is unavailable. */});
 });
}
