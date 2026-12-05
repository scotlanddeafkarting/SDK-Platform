'use server';
import sharp from 'sharp';
import { requireUser } from '@/lib/auth/session';
import { Account } from '@/lib/models';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

export async function uploadProfilePhoto(form:FormData){
 const user=await requireUser();
 const file=form.get('photo');
 if(!(file instanceof File)||file.size===0||file.size>2*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))redirect('/portal/profile?photo=invalid');
 let photo:string;
 try{
  const input=Buffer.from(await file.arrayBuffer());
  const image=sharp(input,{limitInputPixels:25000000});
  const meta=await image.metadata();
  if(!['jpeg','png','webp'].includes(meta.format??''))throw new Error('Invalid image');
  const result=await image.rotate().resize(480,600,{fit:'cover',position:'centre'}).webp({quality:85}).toBuffer();
  photo='data:image/webp;base64,'+result.toString('base64');
 }catch{redirect('/portal/profile?photo=invalid');}
 await Account.updateOne({sdkAccountId:user.accountId},{$set:{profilePhoto:photo}},{runValidators:true});
 revalidatePath('/portal','layout');
 redirect('/portal/profile?photo=saved');
}
export async function removeProfilePhoto(){
 const user=await requireUser();
 await Account.updateOne({sdkAccountId:user.accountId},{$unset:{profilePhoto:1}});
 revalidatePath('/portal','layout');
 redirect('/portal/profile?photo=removed');
}
