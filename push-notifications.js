const crypto = require('node:crypto');
const webpush = require('web-push');
const adminAuth = require('./netlify/functions/admin-auth');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://mnpgapvltdrpztnjmeie.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const PLATFORM_BUSINESS_ID = '__platform__';
const CUSTOMER_EVENT_BUSINESS_ID = '__customers__';

function response(statusCode, body){
  return {
    statusCode: statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Cache-Control': 'no-store'
    },
    body: body == null ? '' : JSON.stringify(body)
  };
}

function getAdminUsername(event){
  var authHeader = event.headers && (event.headers.authorization || event.headers.Authorization) || '';
  var match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? adminAuth.getVerifiedAdminUsername(match[1]) : null;
}

async function verifyRecentSignup(userId, email){
  if(!userId || !email || !SUPABASE_KEY) throw new Error('Enskripsyon an pa ka verifye.');
  var res = await fetch(SUPABASE_URL+'/auth/v1/admin/users/'+encodeURIComponent(userId), {
    headers: {apikey: SUPABASE_KEY, Authorization: 'Bearer '+SUPABASE_KEY}
  });
  if(!res.ok) throw new Error('Nouvo kont lan pa ka verifye.');
  var result = await res.json();
  var user = result.user || result;
  var createdAt = new Date(user.created_at || '').getTime();
  if(user.id !== userId || String(user.email||'').toLowerCase() !== String(email).toLowerCase()
    || !Number.isFinite(createdAt) || Date.now()-createdAt > 60*60*1000)
    throw new Error('Enskripsyon an pa resan oswa li pa matche.');
  return {id:user.id,email:user.email};
}

function requirePushConfig(){
  var publicKey = process.env.VAPID_PUBLIC_KEY || '';
  var privateKey = process.env.VAPID_PRIVATE_KEY || '';
  if(!publicKey || !privateKey || !process.env.VAPID_SUBJECT){
    throw new Error('VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY ak VAPID_SUBJECT dwe konfigire.');
  }
  if(!SUPABASE_KEY) throw new Error('SUPABASE_SERVICE_KEY manke.');
  if(!/^[A-Za-z0-9_-]+$/.test(publicKey)||!/^[A-Za-z0-9_-]+$/.test(privateKey)){
    throw new Error('Kle VAPID yo pa nan fòma valab.');
  }
  var publicBytes=Buffer.from(publicKey,'base64url');
  var privateBytes=Buffer.from(privateKey,'base64url');
  if(publicBytes.length!==65||privateBytes.length!==32){
    throw new Error('Kle VAPID yo pa nan fòma valab.');
  }
  var curve=crypto.createECDH('prime256v1');
  curve.setPrivateKey(privateBytes);
  if(!curve.getPublicKey().equals(publicBytes)){
    throw new Error('VAPID_PUBLIC_KEY ak VAPID_PRIVATE_KEY pa soti nan menm pè a.');
  }
  webpush.setVapidDetails(process.env.VAPID_SUBJECT, publicKey, privateKey);
}

function restRequest(path, method, body, prefer){
  var headers = {
    apikey: SUPABASE_KEY,
    Authorization: 'Bearer ' + SUPABASE_KEY,
    'Content-Type': 'application/json'
  };
  if(prefer) headers.Prefer = prefer;
  return fetch(SUPABASE_URL + '/rest/v1/' + path, {
    method: method,
    headers: headers,
    body: body == null ? undefined : JSON.stringify(body)
  }).then(function(res){
    return res.text().then(function(text){
      var data = null;
      try{ data = text ? JSON.parse(text) : null; }catch(error){ data = text; }
      if(!res.ok) throw new Error('Supabase push request refused (' + res.status + ').');
      return data;
    });
  });
}

async function authenticate(event){
  var authHeader = event.headers && (event.headers.authorization || event.headers.Authorization) || '';
  var match = authHeader.match(/^Bearer\s+(.+)$/i);
  if(!match) throw new Error('Connexion requise.');
  var anonKey = SUPABASE_ANON_KEY || SUPABASE_KEY;
  if(!anonKey) throw new Error('SUPABASE_ANON_KEY manke.');
  var res = await fetch(SUPABASE_URL + '/auth/v1/user', {
    headers: {apikey: anonKey, Authorization: 'Bearer ' + match[1]}
  });
  if(!res.ok) throw new Error('Sesyon an pa valab. Rekonekte.');
  var user = await res.json();
  return {id: user.id, email: user.email};
}

async function getMembership(businessId, userId){
  var rows = await restRequest(
    'team_members?business_id=eq.' + encodeURIComponent(businessId)
      + '&user_id=eq.' + encodeURIComponent(userId)
      + '&active=eq.true&select=user_id,business_id,name,role&limit=1',
    'GET'
  );
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

function cleanText(value, maxLength){
  return String(value == null ? '' : value).replace(/[<>]/g, '').trim().slice(0, maxLength || 90);
}

function makePayload(type, details, storeName, actorName){
  var amount = Number(details.amount || 0);
  var titles = {
    customer_welcome: 'Byenveni sou Konektem',
    customer_trial_ending: 'Esè gratis ou ap fini',
    customer_trial_expired: 'Kontinye sou Konektem',
    customer_subscription_ending: 'Plan Premium ou',
    customer_subscription_expired: 'Renouvle Premium'
  };
  var title = titles[type] || 'Konektem · ' + (cleanText(storeName, 45) || 'Boutique');
  var body;
  if(type === 'attendance_in') body = actorName + ' kòmanse travay.';
  else if(type === 'attendance_out') body = actorName + ' fini travay.';
  else if(type === 'sale') body = actorName + ' fè vant #'+cleanText(details.saleNo, 18)+' · '+amount.toLocaleString('fr-HT')+' HTG.';
  else if(type === 'refund') body = actorName + ' fè ranbousman vant #'+cleanText(details.saleNo, 18)+' · '+amount.toLocaleString('fr-HT')+' HTG.';
  else if(type === 'low_stock') body = 'Stock ba: '+cleanText(details.productName, 55)+' ('+cleanText(details.stock, 12)+' rete).';
  else if(type === 'expense') body = actorName + ' anrejistre depans '+amount.toLocaleString('fr-HT')+' HTG.';
  else if(type === 'payroll') body = actorName + ' anrejistre peman salè '+amount.toLocaleString('fr-HT')+' HTG.';
  else if(type === 'withdrawal') body = actorName + ' anrejistre yon retrè '+amount.toLocaleString('fr-HT')+' HTG.';
  else if(type === 'platform_signup') body = 'Nouvo kont Konektem kreye: '+cleanText(details.email, 70)+'.';
  else if(type === 'platform_payment' || type === 'platform_subscription_started'){
    if(details.source === 'admin'){
      body = 'Premium aktive pa administratè pou '+cleanText(details.email, 70)
        +(details.plan ? ' ('+cleanText(details.plan, 20)+')' : '')+'.';
    }else{
      var currency = details.currency === 'HTG' ? 'HTG' : 'USD';
      var formattedAmount = amount.toLocaleString(currency === 'HTG' ? 'fr-HT' : 'en-US');
      body = 'Nouvo abònman Premium konfime'+(details.plan ? ' ('+cleanText(details.plan, 20)+')' : '')
        +(details.email ? ' pou '+cleanText(details.email, 70) : '')
        +' · '+formattedAmount+' '+currency+' · '+cleanText(details.paymentId, 45)+'.';
    }
  }
  else if(type === 'platform_trial_expired'){
    body = 'Esè gratis la fini pou '+cleanText(details.bizname, 55)
      +(details.email ? ' ('+cleanText(details.email, 70)+')' : '')+'.';
  }
  else if(type === 'customer_welcome'){
    body = 'Byenveni sou Konektem! Ajoute pwodwi ou yo, fè premye lavant ou, epi dekouvri zouti k ap ede biznis ou grandi.';
  }
  else if(type === 'customer_trial_ending'){
    body = 'Esè gratis ou ap fini nan 3 jou. Chwazi Premium pou kontinye jere lavant ak stock san entèripsyon.';
  }
  else if(type === 'customer_trial_expired'){
    body = 'Esè gratis ou fini. Konekte sou Konektem pou chwazi Premium epi kontinye sèvi ak zouti biznis ou yo.';
  }
  else if(type === 'customer_subscription_ending'){
    body = 'Plan Premium ou ap fini nan 3 jou. Renouvle kounye a pou kontinye itilize zouti yo san entèripsyon.';
  }
  else if(type === 'customer_subscription_expired'){
    body = 'Plan Premium ou fini. Chwazi yon plan nan Konektem pou kontinye sèvi ak zouti Premium yo.';
  }
  else if(type === 'platform_subscription_ending'){
    body = 'Abònman Premium la ap fini nan 3 jou pou '+cleanText(details.bizname, 55)
      +(details.email ? ' ('+cleanText(details.email, 70)+')' : '')+'.';
  }
  else if(type === 'platform_subscription_expired'){
    body = 'Abònman Premium lan fini pou '+cleanText(details.bizname, 55)
      +(details.email ? ' ('+cleanText(details.email, 70)+')' : '')+'.';
  }
  else return null;
  return JSON.stringify({
    title: title,
    body: body,
    url: type.indexOf('platform_') === 0 ? '/admin.html' : '/app.html',
    tag: 'konektem-' + type + '-' + cleanText(details.eventId, 50)
  });
}

async function deliverToSubscriptions(rows, payload, deliveryFailures){
  if(!Array.isArray(rows) || !rows.length) return 0;
  var sent = 0;
  await Promise.all(rows.map(async function(row){
    var subscription = {
      endpoint: row.endpoint,
      keys: {p256dh: row.p256dh, auth: row.auth}
    };
    try{
      await webpush.sendNotification(subscription, payload, {TTL: 60 * 60});
      sent++;
    }catch(error){
      if(deliveryFailures){
        var statusCode = Number(error.statusCode);
        var failureCode = Number.isInteger(statusCode) && statusCode > 0 ? String(statusCode) : 'unknown';
        deliveryFailures[failureCode] = (deliveryFailures[failureCode] || 0) + 1;
      }
      if(error.statusCode === 404 || error.statusCode === 410){
        var table = row.subscription_table || 'push_subscriptions';
        await restRequest(table+'?id=eq.' + encodeURIComponent(row.id), 'DELETE').catch(function(){});
      }else{
        console.error('[Push] Delivery failed:', error.statusCode || error.message);
      }
    }
  }));
  return sent;
}

async function alreadySent(eventId){
  var rows = await restRequest('push_notification_events?event_id=eq.' + encodeURIComponent(eventId) + '&select=event_id&limit=1', 'GET');
  return Array.isArray(rows) && rows.length > 0;
}

async function markSent(eventId, businessId, eventType){
  await restRequest('push_notification_events', 'POST', {
    event_id: eventId,
    business_id: businessId,
    event_type: eventType,
    sent_at: new Date().toISOString()
  }, 'resolution=ignore-duplicates,return=minimal');
}

async function notifyBusinessOwner(businessId, eventId, eventType, details, actorName){
  if(await alreadySent(eventId)) return {sent: 0, duplicate: true};
  var owners = await restRequest(
    'team_members?business_id=eq.' + encodeURIComponent(businessId)
      + '&role=eq.owner&active=eq.true&select=user_id,name',
    'GET'
  );
  var ownerIds = (Array.isArray(owners) ? owners : []).map(function(owner){return owner.user_id;});
  if(!ownerIds.length) return {sent: 0};
  var subscriptions = await restRequest(
    'push_subscriptions?business_id=eq.' + encodeURIComponent(businessId)
      + '&owner_user_id=in.(' + ownerIds.map(encodeURIComponent).join(',') + ')'
      + '&select=id,endpoint,p256dh,auth',
    'GET'
  );
  var storeRows = await restRequest(
    'konektem_businesses?id=eq.' + encodeURIComponent(businessId) + '&select=bizname&limit=1',
    'GET'
  );
  var storeName = Array.isArray(storeRows) && storeRows[0] ? storeRows[0].bizname : 'Boutique';
  var payload = makePayload(eventType, Object.assign({}, details, {eventId: eventId}), storeName, actorName);
  if(!payload) return {sent: 0};
  var sent = await deliverToSubscriptions(subscriptions, payload);
  if(sent) await markSent(eventId, businessId, eventType);
  return {sent: sent};
}

async function notifyPlatformAdmins(eventId, eventType, details){
  requirePushConfig();
  if(await alreadySent(eventId)) return {sent: 0, duplicate: true};
  var platformSubscriptions = await restRequest(
    'platform_push_subscriptions?select=id,endpoint,p256dh,auth',
    'GET'
  );
  platformSubscriptions = (Array.isArray(platformSubscriptions) ? platformSubscriptions : []).map(function(row){
    return Object.assign({}, row, {subscription_table:'platform_push_subscriptions'});
  });
  var adminIds = String(process.env.PUSH_PLATFORM_ADMIN_USER_IDS || '').split(',')
    .map(function(id){return id.trim();}).filter(Boolean);
  var subscriptions = [];
  if(adminIds.length){
    var legacySubscriptions = await restRequest(
      'push_subscriptions?business_id=eq.' + encodeURIComponent(PLATFORM_BUSINESS_ID)
        + '&owner_user_id=in.(' + adminIds.map(encodeURIComponent).join(',') + ')'
        + '&select=id,endpoint,p256dh,auth',
      'GET'
    );
    subscriptions = Array.isArray(legacySubscriptions) ? legacySubscriptions : [];
  }
  subscriptions = platformSubscriptions.concat(subscriptions);
  var payload = makePayload(eventType, Object.assign({}, details, {eventId: eventId}), 'Konektem Platform', '');
  var deliveryFailures = {};
  var sent = payload ? await deliverToSubscriptions(subscriptions, payload, deliveryFailures) : 0;
  if(sent) await markSent(eventId, PLATFORM_BUSINESS_ID, eventType);
  return {sent: sent, targeted: subscriptions.length, deliveryFailures: deliveryFailures};
}

async function notifyCustomer(email, eventId, eventType, details){
  var customerEmail = String(email || '').trim().toLowerCase();
  if(!customerEmail) return {sent: 0, targeted: 0};
  requirePushConfig();
  if(await alreadySent(eventId)) return {sent: 0, targeted: 0, duplicate: true};
  var subscriptions = uniqueSubscriptions(await getSubscriptionsByEmail(customerEmail));
  var payload = makePayload(
    eventType,
    Object.assign({}, details, {email: customerEmail, eventId: eventId}),
    'Konektem',
    ''
  );
  var deliveryFailures = {};
  var sent = payload ? await deliverToSubscriptions(subscriptions, payload, deliveryFailures) : 0;
  if(sent) await markSent(eventId, CUSTOMER_EVENT_BUSINESS_ID, eventType);
  return {sent: sent, targeted: subscriptions.length, deliveryFailures: deliveryFailures};
}

async function getAllRows(path){
  var rows = [];
  for(var offset=0;;offset+=1000){
    var page = await restRequest(path+'&limit=1000&offset='+offset, 'GET');
    if(!Array.isArray(page)) return rows;
    rows = rows.concat(page);
    if(page.length < 1000) return rows;
  }
}

async function getSubscriptionsByRole(role){
  var members = await getAllRows('team_members?role=eq.'+encodeURIComponent(role)
    +'&active=eq.true&select=user_id');
  var userIds = Array.from(new Set(members.map(function(member){return member.user_id;}).filter(Boolean)));
  var subscriptions = [];
  for(var i=0;i<userIds.length;i+=100){
    var userChunk = userIds.slice(i,i+100);
    var rows = await getAllRows('push_subscriptions?owner_user_id=in.('
      +userChunk.map(encodeURIComponent).join(',')
      +')&select=id,endpoint,p256dh,auth');
    subscriptions = subscriptions.concat(rows);
  }
  return subscriptions;
}

async function getSubscriptionsByEmail(email){
  return getAllRows('push_subscriptions?subscriber_email=eq.'+encodeURIComponent(email)
    +'&select=id,endpoint,p256dh,auth');
}

function uniqueSubscriptions(rows){
  var byEndpoint = new Map();
  (Array.isArray(rows)?rows:[]).forEach(function(row){
    if(row.endpoint&&!byEndpoint.has(row.endpoint))byEndpoint.set(row.endpoint,row);
  });
  return Array.from(byEndpoint.values());
}

async function getBroadcastAudience(audience){
  if(audience.type === 'admins'){
    var admins = await getAllRows('platform_push_subscriptions?select=id,endpoint,p256dh,auth');
    return admins.map(function(row){return Object.assign({},row,{subscription_table:'platform_push_subscriptions'});});
  }
  if(audience.type === 'owners') return uniqueSubscriptions(await getSubscriptionsByRole('owner'));
  if(audience.type === 'role'){
    var supportedRoles = ['owner','manager','cashier','seller'];
    if(!supportedRoles.includes(audience.role)) throw new Error('Wòl destinatè a pa valab.');
    return uniqueSubscriptions(await getSubscriptionsByRole(audience.role));
  }
  if(audience.type === 'emails'){
    var emails = Array.from(new Set(String(audience.emails||'').split(',')
      .map(function(email){return email.trim().toLowerCase();}).filter(Boolean)));
    if(!emails.length||emails.length>20||emails.some(function(email){return !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);}))
      throw new Error('Antre ant 1 ak 20 imel ki valab, separe ak vigil.');
    var emailSubscriptions = [];
    for(var i=0;i<emails.length;i++){
      emailSubscriptions = emailSubscriptions.concat(await getSubscriptionsByEmail(emails[i]));
    }
    return uniqueSubscriptions(emailSubscriptions);
  }
  if(audience.type === 'all'){
    var allBusiness = await getAllRows('push_subscriptions?select=id,endpoint,p256dh,auth');
    var allAdmins = await getAllRows('platform_push_subscriptions?select=id,endpoint,p256dh,auth');
    return uniqueSubscriptions(allBusiness.concat(allAdmins.map(function(row){
      return Object.assign({},row,{subscription_table:'platform_push_subscriptions'});
    })));
  }
  throw new Error('Chwazi yon gwoup destinatè ki valab.');
}

exports.notifyPlatformAdmins = notifyPlatformAdmins;
exports.notifyCustomer = notifyCustomer;
exports.makePayload = makePayload;

exports.handler = async function(event){
  if(event.httpMethod === 'OPTIONS') return response(200, {});
  var action = event.queryStringParameters && event.queryStringParameters.action || '';
  try{
    if(action === 'config' && event.httpMethod === 'GET'){
      var publicKey = process.env.VAPID_PUBLIC_KEY || '';
      if(!publicKey) return response(503, {error: 'VAPID public key poko konfigire.'});
      var isPlatformAdmin = false;
      try{
        var configUser = await authenticate(event);
        isPlatformAdmin = String(process.env.PUSH_PLATFORM_ADMIN_USER_IDS || '').split(',')
          .map(function(id){return id.trim();}).includes(configUser.id);
      }catch(error){}
      return response(200, {publicKey: publicKey, platformAdmin: isPlatformAdmin});
    }
    requirePushConfig();
    var body = JSON.parse(event.body || '{}');

    if(action === 'platform-subscribe' && event.httpMethod === 'POST'){
      var adminUsername = getAdminUsername(event);
      if(!adminUsername) return response(401, {error: 'Sesyon administratè a pa valab. Rekonekte.'});
      var platformEndpoint = body.subscription && body.subscription.endpoint;
      var platformKeys = body.subscription && body.subscription.keys;
      if(!platformEndpoint || !platformKeys || !platformKeys.p256dh || !platformKeys.auth)
        return response(400, {error: 'Abònman push administratè a pa konplè.'});
      await restRequest('platform_push_subscriptions?on_conflict=endpoint', 'POST', {
        admin_username: adminUsername,
        endpoint: platformEndpoint,
        p256dh: platformKeys.p256dh,
        auth: platformKeys.auth,
        updated_at: new Date().toISOString()
      }, 'resolution=merge-duplicates,return=minimal');
      return response(200, {success: true});
    }

    if(action === 'platform-unsubscribe' && event.httpMethod === 'POST'){
      var unsubscribeAdmin = getAdminUsername(event);
      if(!unsubscribeAdmin) return response(401, {error: 'Sesyon administratè a pa valab. Rekonekte.'});
      await restRequest('platform_push_subscriptions?admin_username=eq.'+encodeURIComponent(unsubscribeAdmin)
        +'&endpoint=eq.'+encodeURIComponent(body.endpoint || ''), 'DELETE');
      return response(200, {success: true});
    }

    if(action === 'platform-status' && event.httpMethod === 'POST'){
      var statusAdmin = getAdminUsername(event);
      if(!statusAdmin) return response(401, {error: 'Sesyon administratè a pa valab. Rekonekte.'});
      var adminEndpoints = await restRequest('platform_push_subscriptions?admin_username=eq.'
        +encodeURIComponent(statusAdmin)+'&endpoint=eq.'+encodeURIComponent(body.endpoint||'')
        +'&select=id&limit=1','GET');
      return response(200,{subscribed:Array.isArray(adminEndpoints)&&adminEndpoints.length>0});
    }

    if(action === 'platform-event' && event.httpMethod === 'POST'){
      if(!getAdminUsername(event)) return response(401, {error: 'Sesyon administratè a pa valab. Rekonekte.'});
      if(body.type !== 'platform_subscription_started' || !body.eventId)
        return response(400, {error: 'Evènman platfòm sa a pa valab.'});
      await notifyPlatformAdmins(cleanText(body.eventId, 160), body.type, body.details || {});
      return response(200, {success: true});
    }

    if(action === 'platform-broadcast' && event.httpMethod === 'POST'){
      if(!getAdminUsername(event)) return response(401, {error: 'Sesyon administratè a pa valab. Rekonekte.'});
      var title = cleanText(body.title, 80);
      var message = cleanText(body.message, 500);
      var broadcastId = cleanText(body.eventId, 120);
      if(!title||!message||!broadcastId) return response(400, {error: 'Tit, mesaj ak id alèt la obligatwa.'});
      if(await alreadySent('platform-broadcast:'+broadcastId))
        return response(200, {success:true,duplicate:true,sent:0});
      var targets;
      try{
        targets = await getBroadcastAudience(body.audience||{});
      }catch(targetError){
        if(/pa valab|Antre ant 1 ak 20/.test(targetError.message))
          return response(400,{error:targetError.message});
        throw targetError;
      }
      var payload = JSON.stringify({
        title:title,
        body:message,
        url:body.audience&&body.audience.type==='admins'?'/admin.html':'/app.html',
        tag:'konektem-broadcast-'+broadcastId
      });
      var deliveryFailures = {};
      var delivered = await deliverToSubscriptions(targets,payload,deliveryFailures);
      if(delivered) await markSent('platform-broadcast:'+broadcastId,PLATFORM_BUSINESS_ID,'platform_broadcast');
      return response(200,{
        success:true,
        targeted:targets.length,
        sent:delivered,
        deliveryFailures:deliveryFailures
      });
    }

    if(action === 'platform-signup' && event.httpMethod === 'POST'){
      var signupUser;
      try{
        signupUser = await authenticate(event);
      }catch(error){
        signupUser = await verifyRecentSignup(body.userId, body.email);
      }
      var signupNotification = await notifyPlatformAdmins(
        'platform-signup:' + signupUser.id,
        'platform_signup',
        {email: signupUser.email}
      );
      return response(200, {
        success: true,
        targeted: signupNotification.targeted,
        sent: signupNotification.sent,
        deliveryFailures: signupNotification.deliveryFailures
      });
    }

    var user = await authenticate(event);
    if(action === 'subscription-status' && event.httpMethod === 'POST'){
      var statusBusiness = cleanText(body.businessId,120);
      var statusEndpoint = body.endpoint||'';
      var statusMember = await getMembership(statusBusiness,user.id);
      if(!statusMember) return response(403,{error:'Ou pa yon manm aktif nan biznis sa a.'});
      var businessEndpoints = await restRequest('push_subscriptions?business_id=eq.'
        +encodeURIComponent(statusBusiness)+'&owner_user_id=eq.'+encodeURIComponent(user.id)
        +'&endpoint=eq.'+encodeURIComponent(statusEndpoint)+'&select=id&limit=1','GET');
      return response(200,{subscribed:Array.isArray(businessEndpoints)&&businessEndpoints.length>0});
    }

    if(action === 'subscribe' && event.httpMethod === 'POST'){
      var businessId = cleanText(body.businessId, 120);
      var endpoint = body.subscription && body.subscription.endpoint;
      var keys = body.subscription && body.subscription.keys;
      var member = null;
      if(!endpoint || !keys || !keys.p256dh || !keys.auth) return response(400, {error: 'Abònman push la pa konplè.'});
      if(businessId === PLATFORM_BUSINESS_ID){
        var admins = String(process.env.PUSH_PLATFORM_ADMIN_USER_IDS || '').split(',').map(function(id){return id.trim();});
        if(!admins.includes(user.id)) return response(403, {error: 'Ou pa otorize pou aktive alèt platfòm.'});
      }else{
        member = await getMembership(businessId, user.id);
        if(!member) return response(403, {error: 'Ou pa yon manm aktif nan biznis sa a.'});
      }
      await restRequest('push_subscriptions?on_conflict=business_id,endpoint', 'POST', {
        business_id: businessId,
        owner_user_id: user.id,
        subscriber_email: String(user.email||'').toLowerCase(),
        endpoint: endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        updated_at: new Date().toISOString()
      }, 'resolution=merge-duplicates,return=minimal');
      var welcomeSent = 0;
      if(member&&member.role==='owner'&&user.email){
        try{
          var welcome = await notifyCustomer(
            user.email,
            'customer-welcome:'+user.id,
            'customer_welcome',
            {}
          );
          welcomeSent = welcome.sent || 0;
        }catch(error){
          console.error('[Push] Customer welcome failed:',error.message);
        }
      }
      return response(200, {success: true, welcomeSent: welcomeSent});
    }

    if(action === 'unsubscribe' && event.httpMethod === 'POST'){
      var unsubscribeBusiness = cleanText(body.businessId, 120);
      var subEndpoint = body.endpoint || '';
      await restRequest('push_subscriptions?business_id=eq.' + encodeURIComponent(unsubscribeBusiness)
        + '&owner_user_id=eq.' + encodeURIComponent(user.id)
        + '&endpoint=eq.' + encodeURIComponent(subEndpoint), 'DELETE');
      return response(200, {success: true});
    }

    if(action === 'event' && event.httpMethod === 'POST'){
      var eventType = body.type;
      var eventId = cleanText(body.eventId, 160);
      var business = cleanText(body.businessId, 120);
      var allowed = ['attendance_in','attendance_out','sale','refund','low_stock','expense','payroll','withdrawal'];
      if(!allowed.includes(eventType) || !eventId || !business) return response(400, {error: 'Evènman push la pa valab.'});
      var membership = await getMembership(business, user.id);
      var ownerFinanceEvent = ['expense','payroll','withdrawal'].includes(eventType);
      if(!membership || (membership.role === 'owner' && !ownerFinanceEvent))
        return response(403, {error: 'Evènman ekip sa a pa otorize.'});
      var result = await notifyBusinessOwner(business, eventId, eventType, body.details || {}, membership.name);
      return response(200, {success: true, sent: result.sent || 0, duplicate: !!result.duplicate});
    }
    return response(404, {error: 'Aksyon push enkoni.'});
  }catch(error){
    console.error('[Push] Request failed:', error.message);
    var status = /Connexion requise|Sesyon an pa valab|Sesyon administratè a/.test(error.message) ? 401 : 500;
    return response(status, {error: error.message});
  }
};
