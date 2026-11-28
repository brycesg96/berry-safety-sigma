import { useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccountDirectory } from './AccountDirectory';
import { initials } from './model';
import { avatarCacheVersion, avatarImage, avatarOverride, subscribeAvatars } from './profile-photos';
import './profile.css';

export function Avatar({name,userId,email,path,revision=0,className='',size}:{name:string;userId?:string;email?:string;path?:string|null;revision?:number;className?:string;size?:number}){
 const directory=useContext(AccountDirectory);
 const account=directory?.find(person=>person.enabled&&(userId?(person.id===userId||person.personId===userId):!!email&&person.email.toLowerCase()===email.toLowerCase()&&person.name.trim().toLowerCase()===name.trim().toLowerCase()));
 const epoch=useSyncExternalStore(subscribeAvatars,avatarCacheVersion,()=>0);
 const owner=account?.id||userId,override=avatarOverride(owner),baseRevision=account?.avatarRevision??revision;
 const photo=override&&override.revision>=baseRevision?override.path:path!==undefined?path:account?.avatarPath;
 const container=useRef<HTMLSpanElement>(null),[visible,setVisible]=useState(false),[url,setURL]=useState('');
 useEffect(()=>{
  if(!container.current||!photo)return;
  if(!('IntersectionObserver'in window)){setVisible(true);return;}
  const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){setVisible(true);observer.disconnect();}},{rootMargin:'120px'});
  observer.observe(container.current);return()=>observer.disconnect();
 },[photo]);
 useEffect(()=>{
  let active=true;setURL('');
  if(!photo||!visible)return;
  const load=()=>{void avatarImage(photo).then(value=>{if(active)setURL(value);}).catch(()=>{if(active)setURL('');});};
  load();window.addEventListener('online',load);return()=>{active=false;window.removeEventListener('online',load);};
 },[photo,visible,epoch]);
 return <span ref={container} className={'profile-avatar '+className} style={{borderRadius:'50%',...(size?{width:size,height:size,flexBasis:size}:{})}} aria-hidden="true">{url?<img src={url} alt="" decoding="async" loading="lazy" onError={()=>setURL('')}/>:initials(name)}</span>;
}
