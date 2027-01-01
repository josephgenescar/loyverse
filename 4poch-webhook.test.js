const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {EventEmitter}=require('node:events');
const {after,test}=require('node:test');

process.env.SUPABASE_URL='https://supabase.test';
process.env.SUPABASE_SERVICE_KEY='service-test-key';
process.env.FPOCH_SECRET_KEY='test_sk_key';

var paymentRow={
  user_email:'owner@example.com',
  plan:'mensuel',
  amount:20,
  method:'4Poch',
  status:'pending',
  order_id:'KONEKTEM-4POCH-LOCAL',
  payment_token:'provider-456'
};
var requests=[];
var https=require('node:https');
var originalRequest=https.request;
https.request=function(options,callback){
  var url=new URL('https://'+options.hostname+options.path);
  var method=options.method;
  var body='';
  requests.push({url:url,method:method});
  var req=new EventEmitter();
  req.write=function(chunk){body+=chunk;};
  req.end=function(){
    var responseBody=[];
    if(url.pathname==='/rest/v1/konektem_payments'&&method==='GET'){
      if(url.searchParams.has('payment_token')) responseBody=[paymentRow];
      else if(url.searchParams.has('order_id')) responseBody=[paymentRow];
    }else if(url.pathname==='/rest/v1/konektem_users'&&method==='PATCH'){
      responseBody=[JSON.parse(body)];
    }else if(url.pathname==='/rest/v1/konektem_payments'&&method==='PATCH'){
      paymentRow=Object.assign({},paymentRow,JSON.parse(body));
      responseBody=[paymentRow];
    }
    var response=new EventEmitter();
    response.statusCode=200;
    process.nextTick(function(){
      callback(response);
      response.emit('data',Buffer.from(JSON.stringify(responseBody)));
      response.emit('end');
    });
  };
  return req;
};

const webhook=require('./4poch-webhook');
const pushNotifications=require('./push-notifications');
var originalNotify=pushNotifications.notifyPlatformAdmins;
pushNotifications.notifyPlatformAdmins=async function(){};

after(function(){
  https.request=originalRequest;
  pushNotifications.notifyPlatformAdmins=originalNotify;
});

function signedEvent(overrides){
  var payload=Object.assign({
    event:'payment.completed',
    payment_id:'provider-456',
    amount:20,
    currency:'USD'
  },overrides||{});
  var signature=crypto.createHmac('sha256',process.env.FPOCH_SECRET_KEY)
    .update(JSON.stringify(payload)).digest('hex');
  payload.signature=signature;
  return {httpMethod:'POST',body:JSON.stringify(payload)};
}

test('maps completed webhook payment_token to its local order row',async function(){
  requests=[];
  paymentRow=Object.assign({},paymentRow,{status:'pending'});
  var response=await webhook.handler(signedEvent());
  assert.equal(response.statusCode,200);
  assert.equal(paymentRow.status,'confirmed');
  assert.equal(paymentRow.transaction_id,'provider-456');
  var lookup=requests.find(function(request){
    return request.method==='GET'&&request.url.searchParams.has('payment_token');
  });
  assert.ok(lookup);
  var update=requests.find(function(request){
    return request.method==='PATCH'&&request.url.pathname==='/rest/v1/konektem_payments';
  });
  assert.equal(update.url.searchParams.get('order_id'),'eq.KONEKTEM-4POCH-LOCAL');
});

test('rejects a webhook with a forged signature without database access',async function(){
  requests=[];
  var event=signedEvent();
  var payload=JSON.parse(event.body);
  payload.signature='0'.repeat(64);
  event.body=JSON.stringify(payload);
  var response=await webhook.handler(event);
  assert.equal(response.statusCode,401);
  assert.equal(requests.length,0);
});
