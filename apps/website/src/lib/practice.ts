import 'server-only';
import { connectDb } from './db';
import { randomUUID } from 'node:crypto';
export type Practice = {id:string; owner:string; date:string; circuit:string; layout:string; kart:string; conditions:string; seconds:number; notes:string; createdAt:Date};
async function collection(){const m=await connectDb(); if(!m.connection.db) throw new Error('Database unavailable'); return m.connection.db.collection<Practice>('personal_practice_sessions');}
export async function listPractice(owner:string){return (await collection()).find({owner}).sort({date:1,createdAt:1}).toArray();}
export async function insertPractice(owner:string,data:Omit<Practice,'id'|'owner'|'createdAt'>){await (await collection()).insertOne({...data,id:randomUUID(),owner,createdAt:new Date()});}
export async function removePractice(owner:string,id:string){await (await collection()).deleteOne({owner,id});}
export function comparablePractice(rows:Practice[], latest:Practice|undefined){return latest?rows.filter(r=>['circuit','layout','kart','conditions'].every(k=>r[k as 'circuit'].trim().toLowerCase()===latest[k as 'circuit'].trim().toLowerCase())):[];}
