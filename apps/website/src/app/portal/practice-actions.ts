'use server';
import { requireUser } from '@/lib/auth/session';
import { hasMemberAccess } from '@/lib/member-access';
import { insertPractice,removePractice } from '@/lib/practice';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
async function owner(){const u=await requireUser();if(!hasMemberAccess(u))redirect('/portal?denied=1');return u.accountId;}
export async function addPractice(form:FormData){const account=await owner();const val=(k:string)=>String(form.get(k)??'').trim();const date=val('date'),circuit=val('circuit'),layout=val('layout'),kart=val('kart'),conditions=val('conditions'),notes=val('notes'),lap=val('lap');const parts=lap.split(':');const seconds=parts.length===2?Number(parts[0])*60+Number(parts[1]):Number(lap);
if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>new Date().toISOString().slice(0,10)||![circuit,layout,kart,conditions].every(s=>s.length>0&&s.length<=100)||notes.length>500||!/^\d+(?::[0-5]\d)?(?:\.\d{1,3})?$/.test(lap)||!Number.isFinite(seconds)||seconds<=0||seconds>3600)redirect('/portal/statistics?practice=invalid');
await insertPractice(account,{date,circuit,layout,kart,conditions,seconds:Math.round(seconds*1000)/1000,notes});revalidatePath('/portal');revalidatePath('/portal/statistics');redirect('/portal/statistics?practice=saved');}
export async function deletePractice(form:FormData){const account=await owner();const id=String(form.get('id')??'');if(/^[a-f0-9-]{36}$/.test(id))await removePractice(account,id);revalidatePath('/portal');revalidatePath('/portal/statistics');redirect('/portal/statistics?practice=deleted');}
