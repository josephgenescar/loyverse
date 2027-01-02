const https = require('node:https');
const crypto = require('node:crypto');
const {URL} = require('node:url');
const pushNotifications = require('./push-notifications');

const SUPA_URL=process.env.SUPABASE_URL||'https://mnpgapvltdrpztnjmeie.supabase.co';
const SUPA_KEY=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SERVICE_KEY||'';

function supabaseRequest(path,method,body){
  if(!SUPA_KEY) return Promise.reject(new Error('SUPABASE_SERVICE_KEY manke.'));
  var url=new URL(SUPA_URL+path);
  var payload=body==null?'':JSON.stringify(body);
  return new Promise(function(resolve,reject){
    var req=https.request({
      hostname:url.hostname,
      path:url.pathname+url.search,
      method:method,
      headers:{
        apikey:SUPA_KEY,
        Authorization:'Bearer '+SUPA_KEY,
        Accept:'application/json',
        ...(payload?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload)}:{})
      }
    },function(res){
      var data='';
      res.on('data',function(chunk){data+=chunk;});
      res.on('end',function(){
        if(res.statusCode<200||res.statusCode>=300){
          reject(new Error('Supabase refize webhook 4Poch la ('+res.statusCode+').'));
          return;
        }
        try{resolve(data?JSON.parse(data):[]);}catch(error){reject(new Error('Repons Supabase la pa valab.'));}
      });
    });
    req.on('error',reject);
    if(payload) req.write(payload);
    req.end();
  });
}

async function findPayment(paymentId){
  if(!SUPA_KEY) throw new Error('SUPABASE_SERVICE_KEY manke.');
  var columns='user_email,plan,amount,method,status,order_id,payment_token';
  var byToken=await supabaseRequest('/rest/v1/konektem_payments?payment_token=eq.'
    +encodeURIComponent(paymentId)+'&select='+columns+'&limit=1','GET',null);
  if(Array.isArray(byToken)&&byToken.length) return byToken[0];
  var byOrder=await supabaseRequest('/rest/v1/konektem_payments?order_id=eq.'
    +encodeURIComponent(paymentId)+'&select='+columns+'&limit=1','GET',null);
  return Array.isArray(byOrder)&&byOrder.length?byOrder[0]:null;
}

async function activatePremium(payment,paymentId){
  var rows=await supabaseRequest('/rest/v1/konektem_users?email=eq.'
    +encodeURIComponent(payment.user_email),'PATCH',{
      plan:'premium',
      status:'active',
      premium_date:new Date().toISOString(),
      premium_plan:payment.plan,
      premium_order_id:paymentId
    });
  if(!Array.isArray(rows)||!rows.length) throw new Error('Pa jwenn kont Konektem pou aktive Premium lan.');
}

function matchesSignature(expected,received){
  if(!/^[a-f0-9]{64}$/i.test(received||'')) return false;
  var expectedBytes=Buffer.from(expected,'hex');
  var receivedBytes=Buffer.from(received,'hex');
  return expectedBytes.length===receivedBytes.length&&crypto.timingSafeEqual(expectedBytes,receivedBytes);
}

exports.handler=async function(event){
  if(event.httpMethod==='OPTIONS') return {statusCode:200,body:''};
  var secret=process.env.FPOCH_SECRET_KEY||process.env.FPOCH_SANDBOX_SECRET_KEY
    ||process.env.FOURPOCH_SECRET_KEY||'';
  if(!secret) return {statusCode:500,body:JSON.stringify({error:'FPOCH secret key manke.'})};

  try{
    var rawBody=event.isBase64Encoded
      ?Buffer.from(event.body||'','base64')
      :Buffer.from(event.body||'','utf8');
    var payload=JSON.parse(rawBody.toString('utf8'));
    var signature=String(payload.signature||'');
    var unsigned=Object.assign({},payload);
    delete unsigned.signature;
    var rawCandidate=crypto.createHmac('sha256',secret).update(rawBody).digest('hex');
    var jsonCandidate=crypto.createHmac('sha256',secret).update(JSON.stringify(unsigned)).digest('hex');
    if(!matchesSignature(rawCandidate,signature)&&!matchesSignature(jsonCandidate,signature)){
      return {statusCode:401,body:JSON.stringify({error:'Signature 4Poch pa valab.'})};
    }

    var paymentId=String(payload.payment_id||'');
    if(!paymentId) return {statusCode:400,body:JSON.stringify({error:'payment_id manke.'})};
    var payment=await findPayment(paymentId);
    if(!payment) return {statusCode:404,body:JSON.stringify({error:'Kòmand peman 4Poch la pa egziste.'})};

    if(payload.event==='payment.completed'||payload.status==='completed'){
      if(payment.status==='confirmed') return {statusCode:200,body:JSON.stringify({success:true})};
      if(payment.method!=='4Poch'||!payment.user_email
        ||!['mensuel','annuel'].includes(payment.plan)
        ||Math.abs(Number(payload.amount)-Number(payment.amount))>=0.01
        ||payload.currency!=='USD'){
        return {statusCode:400,body:JSON.stringify({error:'Done webhook la pa koresponn ak kòmand lan.'})};
      }
      await activatePremium(payment,paymentId);
      var updated=await supabaseRequest('/rest/v1/konektem_payments?order_id=eq.'
        +encodeURIComponent(payment.order_id)+'&status=in.(pending,failed)','PATCH',{
          status:'confirmed',
          transaction_id:paymentId,
          confirmed_at:new Date().toISOString()
        });
      if(!Array.isArray(updated)||!updated.length){
        var latest=await findPayment(paymentId);
        if(latest&&latest.status==='confirmed') return {statusCode:200,body:JSON.stringify({success:true})};
        throw new Error('Pa t kapab make peman 4Poch la kòm konfime.');
      }
      await pushNotifications.notifyPlatformAdmins('platform-payment:'+paymentId,'platform_payment',{
        paymentId:paymentId,
        amount:payload.amount,
        currency:payload.currency,
        email:payment.user_email,
        plan:payment.plan,
        provider:'4Poch'
      }).catch(function(error){console.warn('[4Poch webhook] Platform payment push failed:',error.message);});
    }else if(payload.event==='payment.failed'||payload.status==='failed'){
      if(payment.status!=='confirmed'){
        await supabaseRequest('/rest/v1/konektem_payments?order_id=eq.'
          +encodeURIComponent(payment.order_id)+'&status=eq.pending','PATCH',{status:'failed'});
      }
    }
    return {statusCode:200,body:JSON.stringify({success:true})};
  }catch(error){
    console.error('[4Poch webhook] Error:',error.message);
    return {statusCode:500,body:JSON.stringify({error:'Nou pa t kapab trete webhook 4Poch la.'})};
  }
};
