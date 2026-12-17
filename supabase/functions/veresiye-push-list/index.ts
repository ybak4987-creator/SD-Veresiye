import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};
function json(body: Record<string, unknown>, status = 200) { return new Response(JSON.stringify(body), {status,headers}); }
function safeEqual(a:string,b:string) { if(a.length!==b.length)return false; let d=0; for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i); return d===0; }
function money(value:number) {
  return `${new Intl.NumberFormat("tr-TR",{minimumFractionDigits:0,maximumFractionDigits:2}).format(Math.abs(Number(value)||0))} TL`;
}
function currentDebtMessage(balance:number) {
  if(balance>0.009)return `Güncel borcunuz ${money(balance)}.`;
  if(balance < -0.009)return `Güncel alacağınız ${money(-balance)}.`;
  return "Güncel borcunuz 0 TL.";
}
function remainingDebtMessage(balance:number) {
  if(balance>0.009)return `Kalan borcunuz ${money(balance)}.`;
  if(balance < -0.009)return `Borcunuz kapandı; ${money(-balance)} alacağınız var.`;
  return "Kalan borcunuz 0 TL. Veresiye hesabınız kapandı.";
}
function secretKey() {
  const keys=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}");
  const k=keys.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!k)throw new Error("Supabase secret key missing"); return k as string;
}
async function webhookSecret(db: ReturnType<typeof admin>) {
  const {data,error}=await db.rpc("get_push_webhook_secret");
  if(error||typeof data!=="string"||data.length<32)throw new Error("Push webhook secret missing");
  return data;
}
const enc=new TextEncoder();
async function verifyToken(token:string) {
  const parts=token.split("."); if(parts.length!==2||!parts[0]||!parts[1])return null;
  const digest=await crypto.subtle.digest("SHA-256",enc.encode(`SilopiDijital-Veresiye:v1:customer-session:${secretKey()}`));
  const key=await crypto.subtle.importKey("raw",digest,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=await crypto.subtle.sign("HMAC",key,enc.encode(parts[0]));
  const expected=Array.from(new Uint8Array(sig),b=>b.toString(16).padStart(2,"0")).join("");
  if(!safeEqual(expected,parts[1]))return null;
  try {
    const s=parts[0].replace(/-/g,"+").replace(/_/g,"/");
    const payload=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s+"=".repeat((4-s.length%4)%4)),c=>c.charCodeAt(0))));
    if(typeof payload.exp!=="number"||payload.exp<Date.now()/1000||typeof payload.customer_id!=="string"||
      typeof payload.business_id!=="string"||typeof payload.code_hash!=="string"||typeof payload.issued_at_ms!=="number")return null;
    return payload;
  } catch{return null;}
}
function admin(){return createClient(Deno.env.get("SUPABASE_URL")!,secretKey(),{auth:{persistSession:false,autoRefreshToken:false}});}
async function customerOwner(db:ReturnType<typeof admin>,token:string){
  const p=await verifyToken(token); if(!p)return null;
  const {data:b,error:be}=await db.rpc("get_default_business_id");
  if(be||b!==p.business_id)return null;
  const {data:a,error}=await db.from("veresiye_portal_access").select("customer_id,access_code_hash,updated_at,is_active")
    .eq("business_id",p.business_id).eq("customer_id",p.customer_id).eq("is_active",true).maybeSingle();
  if(error||!a||a.access_code_hash!==p.code_hash||(a.updated_at&&new Date(a.updated_at).getTime()>p.issued_at_ms))return null;
  return {customerId:String(p.customer_id),businessId:String(p.business_id)};
}
async function subscriptions(db:ReturnType<typeof admin>,customerId:string,businessId:string){
  const {data,error}=await db.from("push_subscriptions").select("id,endpoint,p256dh,auth")
    .eq("customer_id",customerId).eq("business_id",businessId).order("created_at",{ascending:true});
  if(error)throw error; return data||[];
}
async function claimEvent(db:ReturnType<typeof admin>,eventKey:string,eventType:string,eventId:string,customerId:string,businessId:string){
  const {error}=await db.from("push_events").insert({event_key:eventKey,event_type:eventType,event_id:eventId,
    customer_id:customerId,business_id:businessId,status:"processing",claimed_at:new Date().toISOString()});
  if(!error)return true;
  if(error.code==="23505")return false;
  throw error;
}
Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers});
  if(req.method!=="POST")return json({success:false,message:"POST required"},405);
  try{
    const body=await req.json() as Record<string,unknown>;
    const action=String(body.action||"");
    const db=admin();

    if(action==="test"){
      const owner=await customerOwner(db,String(body.session_token||""));
      if(!owner)return json({success:false,message:"Müşteri oturumu geçersiz."},401);
      return json({success:true,subscriptions:await subscriptions(db,owner.customerId,owner.businessId)});
    }

    if(action==="remove"){
      const id=String(body.subscription_id||""); const endpoint=String(body.endpoint||"");
      if(Boolean(id)===Boolean(endpoint))return json({success:false,message:"Tek cihaz aboneliği gerekli."},400);
      if(body.webhook_secret){
        const expected=await webhookSecret(db);
        const customerId=String(body.customer_id||""); const businessId=String(body.business_id||"");
        if(!safeEqual(String(body.webhook_secret),expected)||!customerId||!businessId)return json({success:false,message:"Yetkisiz."},401);
        let q=db.from("push_subscriptions").delete().eq("customer_id",customerId).eq("business_id",businessId);
        q=id?q.eq("id",id):q.eq("endpoint",endpoint);
        const {error}=await q;if(error)throw error;return json({success:true});
      }
      const owner=await customerOwner(db,String(body.session_token||""));
      if(!owner)return json({success:false,message:"Müşteri oturumu geçersiz."},401);
      let q=db.from("push_subscriptions").delete().eq("customer_id",owner.customerId).eq("business_id",owner.businessId);
      q=id?q.eq("id",id):q.eq("endpoint",endpoint);
      const {error}=await q;if(error)throw error;return json({success:true});
    }

    if(action==="prepare_manual_reminder"){
      const expected=await webhookSecret(db);
      if(!safeEqual(String(body.webhook_secret||""),expected))return json({success:false,message:"Yetkisiz webhook."},401);
      const customerId=String(body.customer_id||""); const businessId=String(body.business_id||"");
      const eventId=String(body.event_id||""); const requestedBy=String(body.requested_by_staff_id||"");
      const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if(!uuid.test(customerId)||!uuid.test(businessId)||!uuid.test(eventId)||!uuid.test(requestedBy))
        return json({success:false,message:"Ödeme hatırlatma bilgileri geçersiz."},400);
      const {data:business,error:be}=await db.rpc("get_default_business_id");
      if(be||business!==businessId)return json({success:false,message:"İşletme doğrulanamadı."},403);
      const {data:customer,error:ce}=await db.from("customers").select("id,business_id,balance")
        .eq("id",customerId).eq("business_id",businessId).maybeSingle();
      if(ce)throw ce;
      if(!customer)return json({success:false,message:"Müşteri bulunamadı."},404);
      if(!Number.isFinite(Number(customer.balance))||Number(customer.balance)<=0.009)
        return json({success:false,message:"Bu müşterinin açık borcu bulunmuyor."},409);
      const {data:access,error:ae}=await db.from("veresiye_portal_access").select("customer_id")
        .eq("customer_id",customerId).eq("business_id",businessId).eq("is_active",true).maybeSingle();
      if(ae)throw ae;
      if(!access)return json({success:false,message:"Müşterinin MEYUBA Veresiye erişimi etkin değil."},409);
      const {error:insertError}=await db.from("push_reminder_events").insert({
        id:eventId,business_id:businessId,customer_id:customerId,requested_by_staff_id:requestedBy,status:"processing",
      });
      if(insertError){
        if(insertError.code==="23505")return json({success:true,duplicate:true,event_id:eventId});
        throw insertError;
      }
      const list=await subscriptions(db,customerId,businessId);
      if(!list.length){
        await db.from("push_reminder_events").update({status:"no_subscribers",completed_at:new Date().toISOString()})
          .eq("id",eventId).eq("business_id",businessId);
        return json({success:true,no_subscribers:true,event_id:eventId,subscriptions:[]});
      }
      return json({success:true,event_id:eventId,customer_id:customerId,business_id:businessId,
        title:"MEYUBA Veresiye",
        body:"Ferhat Büfe size bir ödeme hatırlatması gönderdi. Güncel hesabınızı görüntülemek için MEYUBA Veresiye uygulamasını açın.",
        subscriptions:list});
    }

    if(action==="complete_manual_reminder"){
      const expected=await webhookSecret(db);
      if(!safeEqual(String(body.webhook_secret||""),expected))return json({success:false,message:"Yetkisiz webhook."},401);
      const eventId=String(body.event_id||""); const customerId=String(body.customer_id||"");
      const businessId=String(body.business_id||""); const status=String(body.status||"");
      const sent=Number(body.sent_count||0); const total=Number(body.total_count||0);
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId)||
        !["sent","partial_failed","failed"].includes(status)||!Number.isInteger(sent)||sent<0||!Number.isInteger(total)||total<0||sent>total)
        return json({success:false,message:"Ödeme hatırlatma sonucu geçersiz."},400);
      const {error}=await db.from("push_reminder_events").update({status,sent_count:sent,total_count:total,
        last_error:String(body.last_error||"").slice(0,500)||null,completed_at:new Date().toISOString()})
        .eq("id",eventId).eq("customer_id",customerId).eq("business_id",businessId);
      if(error)throw error;
      return json({success:true});
    }

    if(action==="prepare_event"){
      const expected=await webhookSecret(db);
      if(!safeEqual(String(body.webhook_secret||""),expected))return json({success:false,message:"Yetkisiz webhook."},401);
      const eventType=String(body.event_type||""); const eventId=String(body.event_id||"");
      if(!["sales","customer_payments","sale_returns"].includes(eventType)||! /^[0-9a-f-]{36}$/i.test(eventId))
        return json({success:false,message:"Olay bilgisi geçersiz."},400);
      const {data:business,error:be}=await db.rpc("get_default_business_id");
      if(be||typeof business!=="string"||!business)throw new Error("İşletme doğrulanamadı.");
      let customerId=""; let businessId=business; let title="MEYUBA Veresiye"; let message=""; let currentBalance=0;
      let eventIdForLog=eventId; let eventKey=`${eventType}:${eventId}`;
      if(eventType==="sales"){
        const {data:sale,error}=await db.from("sales").select("id,customer_id,business_id,total,refund_amount,payment_method,deleted_at")
          .eq("id",eventId).maybeSingle();
        if(error)throw error;
        if(!sale||sale.deleted_at||!sale.customer_id)return json({success:true,skipped:"veresiye satışı değil"});
        if(sale.business_id&&sale.business_id!==business)return json({success:true,skipped:"başka işletme"});
        customerId=String(sale.customer_id); businessId=String(sale.business_id||business);
        const {data:customer,error:customerError}=await db.from("customers").select("id,business_id,balance")
          .eq("id",customerId).eq("business_id",businessId).maybeSingle();
        if(customerError)throw customerError;
        if(!customer)return json({success:true,skipped:"müşteri bulunamadı"});
        currentBalance=Number(customer.balance||0);
        if(sale.payment_method==="credit"){
          if(Number(sale.total||0)-Number(sale.refund_amount||0)<=0)return json({success:true,skipped:"net veresiye tutarı sıfır"});
        }else if(sale.payment_method==="split"){
          let rows:any[]=[];
          for(let i=0;i<8;i++){
            const {data,error:pe}=await db.from("sale_payments").select("amount").eq("sale_id",eventId).eq("method","credit").gt("amount",0);
            if(pe)throw pe; rows=data||[]; if(rows.length)break;
            if(i<7)await new Promise(r=>setTimeout(r,250));
          }
          if(rows.reduce((s,r)=>s+Number(r.amount||0),0)<=0.009)return json({success:true,skipped:"veresiye payı yok"});
        }else return json({success:true,skipped:"nakit/kart/iban satış"});
        title="Yeni alışveriş kaydedildi";
        message=`Yeni veresiye alışverişiniz kaydedildi. ${currentDebtMessage(currentBalance)}`;
      }else if(eventType==="sale_returns"){
        const {data:returned,error:re}=await db.from("sale_returns")
          .select("id,sale_id,amount,business_id").eq("id",eventId).maybeSingle();
        if(re)throw re;
        if(!returned||!returned.sale_id||!Number.isFinite(Number(returned.amount))||Number(returned.amount)<=0)
          return json({success:true,skipped:"geçersiz iade kaydı"});
        if(returned.business_id&&returned.business_id!==business)
          return json({success:true,skipped:"başka işletme"});
        const {data:sale,error:se}=await db.from("sales")
          .select("id,customer_id,business_id,payment_method,refund_amount")
          .eq("id",String(returned.sale_id)).maybeSingle();
        if(se)throw se;
        if(!sale||!sale.customer_id)return json({success:true,skipped:"müşterili satış değil"});
        if(sale.business_id&&sale.business_id!==business)
          return json({success:true,skipped:"başka işletme"});
        if(!["credit","split"].includes(String(sale.payment_method)))
          return json({success:true,skipped:"iade cari bakiyeyi etkilemiyor"});
        customerId=String(sale.customer_id);
        businessId=String(sale.business_id||returned.business_id||business);
        if(businessId!==business)return json({success:true,skipped:"başka işletme"});
        const {data:customer,error:ce}=await db.from("customers").select("id,business_id,balance")
          .eq("id",customerId).eq("business_id",businessId).maybeSingle();
        if(ce)throw ce;
        if(!customer)return json({success:true,skipped:"müşteri bulunamadı"});
        currentBalance=Number(customer.balance||0);
        const refundTotal=Number(sale.refund_amount||0);
        if(!Number.isFinite(refundTotal)||refundTotal<=0)
          return json({success:true,skipped:"iade toplamı doğrulanamadı"});
        title="İade işlemi kaydedildi";
        message=`${money(refundTotal)} tutarında toplam iadeniz işlendi. ${remainingDebtMessage(currentBalance)}`;
        // Multiple rows from one multi-product return are collapsed into one push.
        eventIdForLog=String(sale.id);
        eventKey=`sale_returns:${sale.id}:${refundTotal.toFixed(2)}`;
      }else{
        const {data:payment,error}=await db.from("customer_payments").select("id,customer_id,amount,canceled_at")
          .eq("id",eventId).maybeSingle();
        if(error)throw error;
        if(!payment||payment.canceled_at||!payment.customer_id||Number(payment.amount||0)<=0)
          return json({success:true,skipped:"iptal/geçersiz tahsilat"});
        customerId=String(payment.customer_id);
        const {data:customer,error:ce}=await db.from("customers").select("id,business_id,balance").eq("id",customerId).maybeSingle();
        if(ce)throw ce;if(!customer)return json({success:true,skipped:"müşteri bulunamadı"});
        businessId=String(customer.business_id||business);
        if(businessId!==business)return json({success:true,skipped:"başka işletme"});
        currentBalance=Number(customer.balance||0);
        title="Ödeme alındı";
        message=`Ödemeniz ${money(Number(payment.amount||0))} olarak işlendi. ${remainingDebtMessage(currentBalance)}`;
      }
      const {data:access,error:ae}=await db.from("veresiye_portal_access").select("customer_id")
        .eq("customer_id",customerId).eq("business_id",businessId).eq("is_active",true).maybeSingle();
      if(ae)throw ae;if(!access)return json({success:true,skipped:"müşteri portal erişimi etkin değil"});
      if(!await claimEvent(db,eventKey,eventType,eventIdForLog,customerId,businessId))return json({success:true,duplicate:true,event_key:eventKey});
      const list=await subscriptions(db,customerId,businessId);
      if(!list.length){
        await db.from("push_events").update({status:"no_subscribers",completed_at:new Date().toISOString()}).eq("event_key",eventKey);
        return json({success:true,no_subscribers:true,event_key:eventKey,subscriptions:[]});
      }
      return json({success:true,event_key:eventKey,event_type:eventType,customer_id:customerId,business_id:businessId,title,body:message,subscriptions:list});
    }

    if(action==="complete_event"){
      const expected=await webhookSecret(db);
      if(!safeEqual(String(body.webhook_secret||""),expected))return json({success:false,message:"Yetkisiz webhook."},401);
      const key=String(body.event_key||""); const status=String(body.status||"failed");
      const sent=Number(body.sent_count||0);const total=Number(body.total_count||0);
      if(!key||!["sent","partial_failed","failed"].includes(status)||!Number.isInteger(sent)||sent<0||!Number.isInteger(total)||total<0)
        return json({success:false,message:"Olay sonucu geçersiz."},400);
      const {error}=await db.from("push_events").update({status,sent_count:sent,total_count:total,
        last_error:String(body.last_error||"").slice(0,500)||null,completed_at:new Date().toISOString()}).eq("event_key",key);
      if(error)throw error;return json({success:true});
    }
    return json({success:false,message:"Bilinmeyen işlem."},400);
  }catch(e){console.error("veresiye-push-list",e);return json({success:false,message:"Push işlemi başarısız."},500);}
});