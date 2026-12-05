'use client';
import { useState, useEffect } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { uploadProfilePhoto, removeProfilePhoto } from '@/app/portal/photo-actions';
export function ProfilePhotoEditor({photo,avatar,message}:{photo?:string;avatar:string;message?:string}){
 const [file,setFile]=useState<File|null>(null);
 const [preview,setPreview]=useState<string|null>(null);
 useEffect(()=>{if(!file){setPreview(null);return;}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);},[file]);
 return <section className="sdk-profile-photo-editor">
 <img src={preview||photo||avatar} alt="SDK profile photograph preview" className="sdk-profile-photo-preview"/>
 <div className="sdk-profile-photo-controls"><h3 className="text-lg font-bold">SDK Profile Photograph</h3><p className="text-sm text-slate-500">Upload a clear photograph of your face for your SDK profile and membership card. Your Discord avatar stays unchanged.</p>
 {message&&<p role="status" className="mt-2 text-sm text-sky-300">{message==='saved'?'Profile photo updated.':message==='removed'?'Profile photo removed.': 'Please choose a valid JPG, PNG or WebP image under 2 MB.'}</p>}
 <form action={uploadProfilePhoto} className="mt-4 grid gap-3"><label htmlFor="sdk-profile-photo" className="text-sm font-semibold">Choose photograph</label><input id="sdk-profile-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" required onChange={e=>setFile(e.target.files?.[0]??null)}/><p className="text-xs text-slate-500">JPG, PNG or WebP · max 2 MB · centred portrait crop</p><button type="submit" disabled={!file||file.size>2*1024*1024} className="sdk-member-button disabled:opacity-50"><Camera size={16}/> Save profile photo</button></form>
 {photo&&<form action={removeProfilePhoto} className="mt-3"><button type="submit" className="sdk-member-button"><Trash2 size={16}/> Remove photo</button></form>}</div></section>;
}
