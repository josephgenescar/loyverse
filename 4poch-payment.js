const crypto = require('node:crypto');
const pushNotifications = require('./push-notifications');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://mnpgapvltdrpztnjmeie.supabase.co';
const API_BASE = 'https://4poch.com/api';
const PLAN_AMOUNTS = {mensuel:20,annuel:100};
const CORS = {
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'Content-Type, Authorization',
  'Access-Control-Allow-Methods':'GET, POST, OPTIONS'
};

function serviceKey(){
  return process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '';
}

function jsonResponse(statusCode, data){
  return {
    statusCode:statusCode,
    headers:Object.assign({},CORS,{'Content-Type':'application/json'}),
    body:JSON.stringify(data)
  };
}

async function requestJson(url, options){
  var response=await fetch(url,Object.assign({},options,{signal:AbortSignal.timeout(15000)}));
  var text=await response.text();
  var data={};
  if(text){
    try{data=JSON.parse(text);}catch(error){data={message:text};}
  }
  return {status:response.status,data:data};
}

function gatewayHeaders(){
  var apiKey=process.env.FPOCH_API_KEY||process.env.FPOCH_SANDBOX_API_KEY||process.env.FOURPOCH_API_KEY||'';
  var secretKey=process.env.FPOCH_SECRET_KEY||process.env.FPOCH_SANDBOX_SECRET_KEY||process.env.FOURPOCH_SECRET_KEY||'';
  if(!apiKey||!secretKey) throw new Error('FPOCH_API_KEY ak FPOCH_SECRET_KEY manke nan Netlify.');
  return {'X-API-Key':apiKey,'X-Secret-Key':secretKey,'Content-Type':'application/json'};
}

async function gatewayRequest(method, path, body){
  var headers=gatewayHeaders();
  var payload=body==null?undefined:JSON.stringify(body);
  var result=await requestJson(API_BASE+path,{
    method:method,
    headers:headers,
    body:payload
  });
  if(result.status<200||result.status>=300){
    var reason=result.data.message||result.data.error||'4Poch pa t kapab trete demann lan.';
    throw new Error('4Poch refize demann lan ('+result.status+'): '+reason);
  }
  return result;
}

async function supabaseRequest(path, method, data, authToken){
  var key=authToken?process.env.SUPABASE_ANON_KEY:serviceKey();
  if(!key) throw new Error(authToken?'SUPABASE_ANON_KEY manke nan Netlify.':'SUPABASE_SERVICE_KEY manke nan Netlify.');
  var headers={
    apikey:key,
    Authorization:'Bearer '+(authToken||key),
    Accept:'application/json'
  };
  var payload=data==null?undefined:JSON.stringify(data);
  if(payload) headers['Content-Type']='application/json';
  if(method!=='GET'&&method!=='HEAD') headers.Prefer='return=representation';
  var result=await requestJson(SUPABASE_URL+path,{
    method:method,
    headers:headers,
    body:payload
  });
  if(result.status<200||result.status>=300){
    throw new Error('Supabase refize demann peman an ('+result.status+').');
  }
  return result.data;
}

function getBearerToken(event){
  var headers=event.headers||{};
  var value=headers.authorization||headers.Authorization||'';
  var match=String(value).match(/^Bearer\s+(.+)$/i);
  return match?match[1]:'';
}

async function requireBusinessOwner(event, businessId){
  var token=getBearerToken(event);
  if(!token) throw Object.assign(new Error('Konekte kòm pwopriyetè a pou kontinye.'),{statusCode:401});
  var anonKey=process.env.SUPABASE_ANON_KEY||'';
  if(!anonKey) throw new Error('SUPABASE_ANON_KEY manke nan Netlify.');
  var auth=await requestJson(SUPABASE_URL+'/auth/v1/user',{
    method:'GET',
    headers:{apikey:anonKey,Authorization:'Bearer '+token,Accept:'application/json'}
  });
  if(auth.status!==200||!auth.data.id||!auth.data.email){
    throw Object.assign(new Error('Sesyon Supabase la pa valab.'),{statusCode:401});
  }
  var query=new URLSearchParams({
    select:'business_id,user_id,email,name,role,active',
    user_id:'eq.'+auth.data.id,
    business_id:'eq.'+businessId,
    role:'eq.owner',
    active:'eq.true',
    limit:'1'
  });
  var members=await supabaseRequest('/rest/v1/team_members?'+query.toString(),'GET',null,token);
  if(!Array.isArray(members)||!members.length){
    throw Object.assign(new Error('Se pwopriyetè biznis la sèlman ki ka achte oswa renouvle Premium.'),{statusCode:403});
  }
  return {email:auth.data.email,name:members[0].name||auth.data.email};
}

function paymentQuery(reference){
  return '/rest/v1/konektem_payments?order_id=eq.'+encodeURIComponent(reference);
}

async function findPayment(reference){
  var query=new URLSearchParams({
    select:'user_email,plan,amount,method,status,order_id,payment_token,transaction_id',
    order_id:'eq.'+reference,
    limit:'1'
  });
  var rows=await supabaseRequest('/rest/v1/konektem_payments?'+query.toString(),'GET');
  return Array.isArray(rows)&&rows.length?rows[0]:null;
}

function amountMatches(actual, expected){
  var actualNumber=Number(actual),expectedNumber=Number(expected);
  return Number.isFinite(actualNumber)&&Number.isFinite(expectedNumber)
    &&Math.abs(actualNumber-expectedNumber)<0.01;
}

async function activatePremium(email, plan, paymentId){
  var rows=await supabaseRequest('/rest/v1/konektem_users?email=eq.'+encodeURIComponent(email),'PATCH',{
    plan:'premium',
    status:'active',
    premium_date:new Date().toISOString(),
    premium_plan:plan,
    premium_order_id:paymentId
  });
  if(!Array.isArray(rows)||!rows.length) throw new Error('Pa jwenn kont Konektem pou aktive Premium lan.');
}

async function verifyPayment(paymentId){
  var record=await findPayment(paymentId);
  if(!record||record.method!=='4Poch'){
    throw Object.assign(new Error('Kòmand peman 4Poch sa a pa egziste.'),{statusCode:404});
  }
  if(record.status==='confirmed'){
    return {success:true,status:'confirmed',transactionId:record.payment_token||paymentId,plan:record.plan};
  }
  if(!record.payment_token) throw new Error('Kòmand peman an pa gen referans 4Poch.');
  var result=await gatewayRequest('GET','/gateway/v1/payments/'+encodeURIComponent(record.payment_token));
  var payment=result.data&&result.data.data;
  if(!payment||String(payment.payment_id)!==String(record.payment_token)){
    throw new Error('Verifikasyon 4Poch echwe.');
  }
  if(payment.status!=='completed'){
    return {success:false,status:payment.status||'pending'};
  }
  if(!amountMatches(payment.amount,record.amount)||payment.currency!=='USD'
    ||(payment.payment_method&&payment.payment_method!=='4poch_usd')){
    throw new Error('Montan oswa metòd peman an pa koresponn ak kòmand lan.');
  }
  if(!record.user_email||!['mensuel','annuel'].includes(record.plan)){
    throw new Error('Enfòmasyon abònman an pa konplè.');
  }
  await activatePremium(record.user_email,record.plan,record.payment_token);
  var updated=await supabaseRequest(paymentQuery(paymentId)+'&status=in.(pending,failed)','PATCH',{
    status:'confirmed',
    transaction_id:String(payment.payment_id),
    confirmed_at:new Date().toISOString()
  });
  if(!Array.isArray(updated)||!updated.length){
    var latest=await findPayment(paymentId);
    if(latest&&latest.status==='confirmed'){
      return {success:true,status:'confirmed',transactionId:record.payment_token,plan:record.plan};
    }
    throw new Error('Pa t kapab make peman 4Poch la kòm konfime.');
  }
  await pushNotifications.notifyPlatformAdmins('platform-payment:'+record.payment_token,'platform_payment',{
    paymentId:String(record.payment_token),
    amount:payment.amount,
    currency:payment.currency,
    email:record.user_email,
    plan:record.plan,
    provider:'4Poch'
  }).catch(function(error){console.warn('[4Poch] Platform payment push failed:',error.message);});
  return {success:true,status:'confirmed',transactionId:String(payment.payment_id),plan:record.plan};
}

async function createPayment(event){
  var body=JSON.parse(event.body||'{}');
  var plan=body.plan;
  var businessId=String(body.businessId||'').trim();
  if(!Object.prototype.hasOwnProperty.call(PLAN_AMOUNTS,plan)){
    throw Object.assign(new Error('Plan peman an pa valab.'),{statusCode:400});
  }
  if(!businessId||businessId.length>128){
    throw Object.assign(new Error('Biznis aktif la pa valab.'),{statusCode:400});
  }
  var customer=await requireBusinessOwner(event,businessId);
  var siteUrl=(process.env.SITE_URL||'https://konektem.netlify.app').trim().replace(/\/+$/,'');
  var parsedSiteUrl;
  try{parsedSiteUrl=new URL(siteUrl);}catch(error){throw new Error('SITE_URL pa yon URL valab.');}
  if(parsedSiteUrl.protocol!=='https:'&&!(parsedSiteUrl.protocol==='http:'&&['localhost','127.0.0.1'].includes(parsedSiteUrl.hostname))){
    throw new Error('SITE_URL dwe HTTPS, sof si se localhost pou tès lokal.');
  }
  var amount=PLAN_AMOUNTS[plan];
  var reference='KONEKTEM-4POCH-'+crypto.randomBytes(10).toString('hex').toUpperCase();
  var returnUrl=siteUrl+'/payment-return.html?provider=4poch&order='+encodeURIComponent(reference)+'&plan='+encodeURIComponent(plan);
  var result=await gatewayRequest('POST','/gateway/v1/payments',{
    amount:amount,
    currency:'USD',
    payment_method:'4poch_usd',
    redirect_url:returnUrl,
    cancel_url:siteUrl+'/payment-return.html?provider=4poch&cancelled=1&order='+encodeURIComponent(reference)+'&plan='+encodeURIComponent(plan),
    customer_email:customer.email,
    customer_name:customer.name,
    description:'Konektem Premium '+plan+' '+reference
  });
  var payment=result.data&&result.data.data;
  if(!payment||!payment.payment_id||!payment.checkout_url){
    throw new Error('4Poch pa retounen lyen checkout la.');
  }
  if(!amountMatches(payment.amount,amount)||payment.currency!=='USD'){
    throw new Error('4Poch retounen yon montan oswa lajan ki pa koresponn ak plan an.');
  }
  await supabaseRequest('/rest/v1/konektem_payments','POST',{
    user_email:customer.email,
    plan:plan,
    amount:amount,
    method:'4Poch',
    status:'pending',
    order_id:reference,
    payment_token:String(payment.payment_id),
    created_at:new Date().toISOString()
  });
  var checkoutUrl;
  try{checkoutUrl=new URL(payment.checkout_url);}catch(error){throw new Error('4Poch retounen yon checkout URL ki pa valab.');}
  if(checkoutUrl.protocol!=='https:'||checkoutUrl.hostname!=='4poch.com'){
    throw new Error('Checkout URL 4Poch la pa sanble sekirize.');
  }
  return jsonResponse(200,{
    success:true,
    redirectUrl:checkoutUrl.toString(),
    orderId:reference,
    paymentId:String(payment.payment_id),
    plan:plan
  });
}

exports.handler=async function(event){
  if(event.httpMethod==='OPTIONS') return {statusCode:200,headers:CORS,body:''};
  var action=event.queryStringParameters&&event.queryStringParameters.action;
  try{
    if(event.httpMethod==='POST'&&(!action||action==='create')){
      return await createPayment(event);
    }
    if(event.httpMethod==='POST'&&action==='verify'){
      var body=JSON.parse(event.body||'{}');
      var paymentId=String(body.orderId||body.paymentId||'');
      if(!paymentId) return jsonResponse(400,{success:false,error:'Nimewo kòmand lan manke.'});
      return jsonResponse(200,await verifyPayment(paymentId));
    }
    return jsonResponse(405,{success:false,error:'Aksyon sa a pa otorize.'});
  }catch(error){
    console.error('[4Poch payment]',error.message);
    return jsonResponse(error.statusCode||500,{success:false,status:'error',error:error.message});
  }
};
