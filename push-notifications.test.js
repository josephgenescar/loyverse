const assert = require('node:assert/strict');
const {after, test} = require('node:test');
const webpush = require('web-push');

const vapid = webpush.generateVAPIDKeys();
process.env.SUPABASE_URL = 'https://supabase.test';
process.env.SUPABASE_SERVICE_KEY = 'service-test-key';
process.env.SUPABASE_ANON_KEY = 'anon-test-key';
process.env.VAPID_PUBLIC_KEY = vapid.publicKey;
process.env.VAPID_PRIVATE_KEY = vapid.privateKey;
process.env.VAPID_SUBJECT = 'mailto:test@example.com';
process.env.ADMIN_USER = 'platform-admin';
process.env.ADMIN_PASSWORD = 'admin-test-password';
process.env.ADMIN_SESSION_SECRET = 'admin-session-test-secret';

var membershipRole = 'manager';
var ownerSubscriptionsQueried = false;
var subscriberEmailQueried = '';
var platformSubscriptionBody = null;
var platformSubscriptions = [];
var emailSubscriptions = [];
var businessSubscriptionBody = null;
var broadcastRoleQueried = '';
var originalFetch = global.fetch;

global.fetch = async function(input, options){
  var url = new URL(input);
  var method = options && options.method || 'GET';
  var data = null;
  if(url.pathname === '/auth/v1/user'){
    data = {id: 'worker-id', email: 'worker@example.com'};
  }else if(url.pathname.startsWith('/auth/v1/admin/users/')){
    data = {id:'new-user-id',email:'new-user@example.com',created_at:new Date().toISOString()};
  }else if(url.pathname.endsWith('/rest/v1/team_members')){
    if(url.searchParams.has('role')){
      if(url.searchParams.has('business_id')){
        data=[{user_id:'owner-id',name:'Owner'}];
      }else{
        broadcastRoleQueried=url.searchParams.get('role');
        data=[{user_id:'worker-id',name:'Marie'}];
      }
    }else{
      data=[{user_id:'worker-id',business_id:'biz-1',name:'Marie',role:membershipRole}];
    }
  }else if(url.pathname.endsWith('/rest/v1/push_subscriptions')){
    if(method==='GET'){
      if(url.searchParams.has('subscriber_email')){
        subscriberEmailQueried=url.searchParams.get('subscriber_email');
        data=emailSubscriptions;
      }else{
        ownerSubscriptionsQueried=url.searchParams.get('owner_user_id')==='in.(owner-id)';
        data=[];
      }
    }else if(method==='POST')businessSubscriptionBody=JSON.parse(options.body);
  }else if(url.pathname.endsWith('/rest/v1/platform_push_subscriptions')){
    if(method==='POST')platformSubscriptionBody=JSON.parse(options.body);
    else data=platformSubscriptions;
  }else if(url.pathname.endsWith('/rest/v1/konektem_businesses')){
    data = [{bizname:'Boutique Test'}];
  }else if(url.pathname.endsWith('/rest/v1/push_notification_events')){
    data = url.searchParams.has('event_id') ? [] : null;
  }
  var raw = data == null ? '' : JSON.stringify(data);
  return {
    ok: true,
    status: 200,
    json: async function(){return data;},
    text: async function(){return raw;}
  };
};

const pushNotifications = require('./push-notifications');
const adminAuth = require('./netlify/functions/admin-auth');

function makeEvent(type, eventId){
  return {
    httpMethod: 'POST',
    headers: {authorization: 'Bearer user-test-token'},
    queryStringParameters: {action:'event'},
    body: JSON.stringify({
      businessId:'biz-1',
      type:type,
      eventId:eventId,
      details:{saleNo:7,amount:250}
    })
  };
}

after(function(){
  global.fetch = originalFetch;
});

test('only non-owner team members can send owner activity alerts', async function(){
  membershipRole='owner';
  var ownerResponse=await pushNotifications.handler(makeEvent('sale','sale:owner'));
  assert.equal(ownerResponse.statusCode,403);
  assert.equal(ownerSubscriptionsQueried,false);

  var financeResponse=await pushNotifications.handler(makeEvent('withdrawal','withdrawal:owner'));
  assert.equal(financeResponse.statusCode,200);
  assert.equal(ownerSubscriptionsQueried,true);

  ownerSubscriptionsQueried=false;
  membershipRole='cashier';
  var staffResponse=await pushNotifications.handler(makeEvent('sale','sale:staff'));
  assert.equal(staffResponse.statusCode,200);
  assert.equal(JSON.parse(staffResponse.body).sent,0);
  assert.equal(ownerSubscriptionsQueried,true);
});

test('only a valid platform admin session can register platform push', async function(){
  var login=await adminAuth.handler({
    httpMethod:'POST',
    body:JSON.stringify({username:'platform-admin',password:'admin-test-password'})
  });
  var token=JSON.parse(login.body).token;
  var event={
    httpMethod:'POST',
    headers:{authorization:'Bearer '+token},
    queryStringParameters:{action:'platform-subscribe'},
    body:JSON.stringify({
      subscription:{
        endpoint:'https://push.test/platform',
        keys:{p256dh:'test-public-key',auth:'test-auth-key'}
      }
    })
  };
  var response=await pushNotifications.handler(event);
  assert.equal(response.statusCode,200);
  assert.equal(platformSubscriptionBody.admin_username,'platform-admin');
  assert.equal(platformSubscriptionBody.endpoint,'https://push.test/platform');

  event.headers.authorization='Bearer invalid';
  var rejected=await pushNotifications.handler(event);
  assert.equal(rejected.statusCode,401);
});

test('rejects VAPID keys that do not belong to the same pair',async function(){
  var validPrivateKey=process.env.VAPID_PRIVATE_KEY;
  process.env.VAPID_PRIVATE_KEY=webpush.generateVAPIDKeys().privateKey;
  try{
    var response=await pushNotifications.handler({
      httpMethod:'POST',
      headers:{},
      queryStringParameters:{action:'platform-broadcast'},
      body:'{}'
    });
    assert.equal(response.statusCode,500);
    assert.equal(JSON.parse(response.body).error,'VAPID_PUBLIC_KEY ak VAPID_PRIVATE_KEY pa soti nan menm pè a.');
  }finally{
    process.env.VAPID_PRIVATE_KEY=validPrivateKey;
  }
});

test('signup without a returned auth session is verified against a recent Supabase user',async function(){
  var response=await pushNotifications.handler({
    httpMethod:'POST',
    headers:{},
    queryStringParameters:{action:'platform-signup'},
    body:JSON.stringify({userId:'new-user-id',email:'new-user@example.com'})
  });
  assert.equal(response.statusCode,200);
  assert.equal(JSON.parse(response.body).targeted,0);
  assert.equal(JSON.parse(response.body).sent,0);
});

test('active team members can subscribe and admins can target a role',async function(){
  membershipRole='cashier';
  var subscribeResponse=await pushNotifications.handler({
    httpMethod:'POST',
    headers:{authorization:'Bearer user-test-token'},
    queryStringParameters:{action:'subscribe'},
    body:JSON.stringify({
      businessId:'biz-1',
      subscription:{endpoint:'https://push.test/cashier',keys:{p256dh:'key',auth:'auth'}}
    })
  });
  assert.equal(subscribeResponse.statusCode,200);
  assert.equal(businessSubscriptionBody.subscriber_email,'worker@example.com');

  var login=await adminAuth.handler({
    httpMethod:'POST',
    body:JSON.stringify({username:'platform-admin',password:'admin-test-password'})
  });
  var token=JSON.parse(login.body).token;
  var campaign=await pushNotifications.handler({
    httpMethod:'POST',
    headers:{authorization:'Bearer '+token},
    queryStringParameters:{action:'platform-broadcast'},
    body:JSON.stringify({
      title:'Info',
      message:'Message pour les caissiers',
      eventId:'campaign-role-test',
      audience:{type:'role',role:'cashier'}
    })
  });
  assert.equal(campaign.statusCode,200);
  assert.equal(broadcastRoleQueried,'eq.cashier');
  assert.equal(JSON.parse(campaign.body).targeted,0);
});

test('welcomes an owner after the first customer device opts in',async function(){
  membershipRole='owner';
  subscriberEmailQueried='';
  emailSubscriptions=[];
  try{
    var response=await pushNotifications.handler({
      httpMethod:'POST',
      headers:{authorization:'Bearer user-test-token'},
      queryStringParameters:{action:'subscribe'},
      body:JSON.stringify({
        businessId:'biz-1',
        subscription:{endpoint:'https://push.test/customer',keys:{p256dh:'key',auth:'auth'}}
      })
    });
    var result=JSON.parse(response.body);
    assert.equal(response.statusCode,200);
    assert.equal(result.welcomeSent,0);
    assert.equal(subscriberEmailQueried,'eq.worker@example.com');
    assert.equal(businessSubscriptionBody.subscriber_email,'worker@example.com');
    var welcome=JSON.parse(pushNotifications.makePayload('customer_welcome',{},'Konektem',''));
    assert.equal(welcome.title,'Byenveni sou Konektem');
    assert.match(welcome.body,/Ajoute pwodwi/);
    assert.equal(welcome.url,'/app.html');
  }finally{
    membershipRole='manager';
    emailSubscriptions=[];
  }
});

test('customer lifecycle notifications target that customer email and use distinct messages',async function(){
  emailSubscriptions=[{
    id:'customer-sub-2',
    endpoint:'https://push.test/customer',
    p256dh:'test-public-key',
    auth:'test-auth-key'
  }];
  subscriberEmailQueried='';
  try{
    var result=await pushNotifications.notifyCustomer(
      'Trial@Example.com',
      'customer-trial-expired:trial-id:123',
      'customer_trial_expired',
      {}
    );
    assert.equal(subscriberEmailQueried,'eq.trial@example.com');
    assert.equal(result.targeted,1);
    assert.equal(result.sent,0);
    assert.deepEqual(result.deliveryFailures,{unknown:1});
    var ending=JSON.parse(pushNotifications.makePayload('customer_trial_ending',{},'Konektem',''));
    var expired=JSON.parse(pushNotifications.makePayload('customer_trial_expired',{},'Konektem',''));
    assert.equal(ending.title,'Esè gratis ou ap fini');
    assert.match(ending.body,/3 jou/);
    assert.equal(expired.title,'Kontinye sou Konektem');
    assert.match(expired.body,/Esè gratis ou fini/);
    assert.equal(expired.url,'/app.html');
  }finally{
    emailSubscriptions=[];
  }
});

test('reports push service failures for subscribed devices without exposing endpoints',async function(){
  platformSubscriptions=[{
    id:'platform-sub-1',
    endpoint:'https://push.test/platform',
    p256dh:'test-public-key',
    auth:'test-auth-key'
  }];
  try{
    var login=await adminAuth.handler({
      httpMethod:'POST',
      body:JSON.stringify({username:'platform-admin',password:'admin-test-password'})
    });
    var token=JSON.parse(login.body).token;
    var response=await pushNotifications.handler({
      httpMethod:'POST',
      headers:{authorization:'Bearer '+token},
      queryStringParameters:{action:'platform-broadcast'},
      body:JSON.stringify({
        title:'Info',
        message:'Push test',
        eventId:'campaign-delivery-failure-test',
        audience:{type:'admins'}
      })
    });
    var result=JSON.parse(response.body);
    assert.equal(result.targeted,1);
    assert.equal(result.sent,0);
    assert.deepEqual(result.deliveryFailures,{unknown:1});
    assert.equal(JSON.stringify(result).includes('push.test'),false);
  }finally{
    platformSubscriptions=[];
  }
});
