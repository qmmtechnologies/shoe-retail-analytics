import {createClient} from '@supabase/supabase-js';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json'};
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:cors});
const supabaseUrl=process.env.SUPABASE_URL;
const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
export default async (request)=>{
 if(request.method==='OPTIONS')return new Response('',{status:204,headers:cors});
 if(request.method!=='POST')return reply(405,{error:'Method not allowed'});
 if(!supabaseUrl||!serviceKey)return reply(500,{error:'Server configuration missing'});
 const authHeader=request.headers.get('authorization')||'';
 const token=authHeader.startsWith('Bearer ')?authHeader.slice(7):'';
 if(!token)return reply(401,{error:'Authentication required'});
 const admin=createClient(supabaseUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:userErr}=await admin.auth.getUser(token);
 if(userErr||!user)return reply(401,{error:'Invalid session'});
 const {data:superAdmin,error:saErr}=await admin.from('super_admins').select('user_id').eq('user_id',user.id).maybeSingle();
 if(saErr||!superAdmin)return reply(403,{error:'Super admin access required'});
 let body;try{body=await request.json()}catch{return reply(400,{error:'Invalid JSON body'})}
 try{
  if(body.action==='list'){
   const [fr,st]=await Promise.all([admin.from('franchises').select('franchise_id,franchise_code,franchise_name,status').order('created_at',{ascending:false}),admin.from('stores').select('store_id,store_code,store_name,city').order('created_at',{ascending:false})]);
   if(fr.error)throw fr.error;if(st.error)throw st.error;
   return reply(200,{franchises:fr.data||[],stores:st.data||[]});
  }
  if(body.action==='create_franchise'){
   const f=body.franchise||{};
   if(!f.franchise_code?.trim()||!f.franchise_name?.trim())return reply(400,{error:'Franchise code and name are required'});
   const {data,error}=await admin.from('franchises').insert({franchise_code:f.franchise_code.trim(),franchise_name:f.franchise_name.trim(),primary_contact_name:f.primary_contact_name||null,contact_email:f.contact_email||null,contact_phone:f.contact_phone||null,city:f.city||null,state:f.state||null,status:f.status||'active'}).select().single();
   if(error)throw error;return reply(201,{franchise:data});
  }
  if(body.action==='create_store'){
   const s=body.store||{};
   if(!s.store_code?.trim()||!s.store_name?.trim()||!s.franchise_id)return reply(400,{error:'Store code, name and franchise are required'});
   const {data:store,error}=await admin.from('stores').insert({store_code:s.store_code.trim(),store_name:s.store_name.trim(),store_type:'franchise',location_type:s.location_type||'mall',city:s.city||null,state:s.state||null,address_line1:s.address_line1||null,floor_area_sqft:s.floor_area_sqft?Number(s.floor_area_sqft):null}).select().single();
   if(error)throw error;
   const {error:mapError}=await admin.from('franchise_stores').insert({franchise_id:s.franchise_id,store_id:store.store_id});
   if(mapError){await admin.from('stores').delete().eq('store_id',store.store_id);throw mapError}
   return reply(201,{store});
  }
  if(body.action==='create_franchise_user'){
   const u=body.user||{};
   if(!u.full_name?.trim()||!u.email?.trim()||!u.password||!u.franchise_id)return reply(400,{error:'Name, email, password and franchise are required'});
   if(u.password.length<8)return reply(400,{error:'Password must be at least 8 characters'});
   const allowed=['owner','franchise_admin','analyst','viewer'];if(!allowed.includes(u.access_role))return reply(400,{error:'Invalid access role'});
   const {data:created,error:createError}=await admin.auth.admin.createUser({email:u.email.trim(),password:u.password,email_confirm:true,user_metadata:{full_name:u.full_name.trim()}});
   if(createError)throw createError;
   const {error:profileError}=await admin.from('user_profiles').insert({user_id:created.user.id,full_name:u.full_name.trim(),phone:u.phone||null,account_status:'active'});
   if(profileError){await admin.auth.admin.deleteUser(created.user.id);throw profileError}
   const {error:accessError}=await admin.from('franchise_users').insert({franchise_id:u.franchise_id,user_id:created.user.id,access_role:u.access_role,is_active:true});
   if(accessError){await admin.from('user_profiles').delete().eq('user_id',created.user.id);await admin.auth.admin.deleteUser(created.user.id);throw accessError}
   return reply(201,{user_id:created.user.id,email:created.user.email});
  }
  return reply(400,{error:'Unknown action'});
 }catch(err){return reply(400,{error:err?.message||'Operation failed'});}
};
