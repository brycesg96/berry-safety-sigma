import {readdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const root=process.argv[2]||'dist',base=process.argv[3]||'/';
if(!base.startsWith('/')||!base.endsWith('/'))throw Error('Invalid application base');
const html=await readFile(join(root,'index.html'),'utf8');
const critical=new Set(),queue=[...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(match=>match[1]).filter(path=>path.startsWith(base+'assets/')&&/\.(js|css)$/.test(path));
// Precache the small editor module so its first opening also works offline.
for(const name of await readdir(join(root,'assets')))if(/^PhotoEditor-[\w-]+\.js$/.test(name))queue.push(base+'assets/'+name);
const resolve=(value,path)=>{const url=new URL(value,'https://berry.invalid'+path);return url.origin==='https://berry.invalid'&&url.pathname.startsWith(base+'assets/')?url.pathname:null;};
while(queue.length){
 const path=queue.shift();if(critical.has(path))continue;critical.add(path);
 const source=await readFile(join(root,path.slice(base.length)),'utf8');
 if(path.endsWith('.js'))for(const match of source.matchAll(/\b(?:import|export)\s*(?:[^;"']*?\bfrom\s*)?["']([^"']+)["']/g)){const dependency=resolve(match[1],path);if(dependency&&/\.(js|css)$/.test(dependency))queue.push(dependency);}
 if(path.endsWith('.css'))for(const match of source.matchAll(/url\(["']?([^\s)"']+)/g)){const dependency=resolve(match[1],path);if(dependency&&dependency.includes('-latin-')&&dependency.endsWith('.woff2'))critical.add(dependency);}
}
const version=createHash('sha256').update(html).update([...critical].join('\n')).update(await readFile(new URL(import.meta.url))).digest('hex').slice(0,16),cache=`berry-static-${version}`;
const urls=[base,...critical,`${base}favicon.svg`,`${base}brand/hortifrut.svg`];
const publicFiles=[`${base}templates/inspection.xlsx`,`${base}brand/hortifrut-compact.png`,`${base}fonts/report/LiberationSans-Regular.ttf`,`${base}fonts/report/LiberationSans-Bold.ttf`];
const source=`const CACHE=${JSON.stringify(cache)},BASE=${JSON.stringify(base)},FILES=${JSON.stringify(urls)},PUBLIC_FILES=${JSON.stringify(publicFiles)};
const isAsset=path=>(path.startsWith(BASE+'assets/')&&/\\.(js|css|woff2)$/.test(path))||FILES.includes(path)||PUBLIC_FILES.includes(path);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(url=>new Request(url,{cache:'reload'}))))));
self.addEventListener('message',event=>{if(event.data==='ACTIVATE_UPDATE'){self.skipWaiting();return;}if(event.data?.type==='CACHE_USED_ASSETS'&&Array.isArray(event.data.urls)){const paths=[...new Set(event.data.urls.filter(value=>typeof value==='string').map(value=>{try{const url=new URL(value,self.location.origin);return url.origin===self.location.origin&&isAsset(url.pathname)?url.pathname:null;}catch{return null;}}).filter(Boolean))].slice(0,200);event.waitUntil(caches.open(CACHE).then(async cache=>{for(const path of paths)if(!await cache.match(path)){try{const response=await fetch(path);if(response.ok)await cache.put(path,response);}catch{/* Retain the available offline shell. */}}}));}});
self.addEventListener('activate',event=>event.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('berry-static-')&&key!==CACHE).slice(0,-1).map(key=>caches.delete(key)))),self.clients.claim()])));
self.addEventListener('fetch',event=>{const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(BASE)||url.pathname.includes('/api/')||url.pathname.includes('/auth/'))return;
if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.open(CACHE).then(cache=>cache.match(BASE,{ignoreVary:true})).then(response=>response||Response.error())));return;}
if(isAsset(url.pathname))event.respondWith(caches.open(CACHE).then(async cache=>{const cached=(await cache.match(event.request,{ignoreSearch:true,ignoreVary:true}))||(await caches.match(event.request,{ignoreSearch:true,ignoreVary:true}));if(cached)return cached;const response=await fetch(event.request);if(response.ok)try{await cache.put(event.request,response.clone());}catch{/* Storage is optional for online use. */}return response;}));});
`;
await writeFile(join(root,'sw.js'),source);
console.log(`Offline shell: ${critical.size} critical assets, version ${version}`);
