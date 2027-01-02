const assert=require('node:assert/strict');
const {after,test}=require('node:test');

process.env.SUPABASE_URL='https://supabase.test';
process.env.SUPABASE_ANON_KEY='anon-test-key';
process.env.SUPABASE_SERVICE_KEY='service-test-key';
process.env.FPOCH_API_KEY='test_gw_key';
process.env.FPOCH_SECRET_KEY='test_sk_key';
process.env.SITE_URL='https://konektem.test';

var membershipRows=[{business_id:'biz-1',user_id:'owner-1',name:'Owner',role:'owner',active:true}];
var paymentRow=null;
var gatewayStatus='completed';
var gatewayCreateStatus=200;
var gatewayCreateError='';
var calls=[];
var originalFetch=global.fetch;
global.fetch=async function(input,options){
  var url=new URL(input);
  var method=options&&options.method||'GET';
  var body=options&&options.body?JSON.parse(options.body):null;
  var status=200;
  calls.push({url:url,method:method,body:body,headers:options&&options.headers||{}});
  var data={};
  if(url.pathname==='/auth/v1/user'){
    data={id:'owner-1',email:'owner@example.com'};
  }else if(url.pathname==='/rest/v1/team_members'){
    data=membershipRows;
  }else if(url.pathname==='/api/gateway/v1/payments'&&method==='POST'){
    status=gatewayCreateStatus;
    data=gatewayCreateError?{success:false,message:gatewayCreateError}:{data:{
        payment_id:'provider-123',
        amount:body.amount,
        currency:body.currency,
        checkout_url:'https://4poch.com/gateway/checkout/provider-123'
      }};
  }else if(url.pathname==='/rest/v1/konektem_payments'&&method==='POST'){
    paymentRow=body;
    data=[];
  }else if(url.pathname==='/rest/v1/konektem_payments'&&method==='GET'){
    data=paymentRow&&url.searchParams.get('order_id')==='eq.'+paymentRow.order_id
      ?[Object.assign({transaction_id:null},paymentRow)]:[];
  }else if(url.pathname==='/api/gateway/v1/payments/provider-123'){
    data={data:{
      payment_id:'provider-123',
      amount:20,
      currency:'USD',
      payment_method:'4poch_usd',
      status:gatewayStatus
    }};
  }else if(url.pathname==='/rest/v1/konektem_users'&&method==='PATCH'){
    data=[body];
  }else if(url.pathname==='/rest/v1/konektem_payments'&&method==='PATCH'){
    paymentRow=Object.assign({},paymentRow,body);
    data=[paymentRow];
  }
  var raw=JSON.stringify(data);
  return {status:status,ok:status>=200&&status<300,text:async function(){return raw;},json:async function(){return data;}};
};

const payment=require('./4poch-payment');
const pushNotifications=require('./push-notifications');
var originalNotify=pushNotifications.notifyPlatformAdmins;
pushNotifications.notifyPlatformAdmins=async function(){};

after(function(){
  global.fetch=originalFetch;
  pushNotifications.notifyPlatformAdmins=originalNotify;
});

function event(body,token){
  return {
    httpMethod:'POST',
    headers:token?{authorization:'Bearer '+token}:{},
    body:JSON.stringify(body)
  };
}

test('creates an owner-only checkout using the server plan price',async function(){
  calls=[];
  var response=await payment.handler(event({
    plan:'mensuel',
    businessId:'biz-1',
    amount:0,
    email:'attacker@example.com'
  },'owner-token'));
  var result=JSON.parse(response.body);
  assert.equal(response.statusCode,200);
  assert.equal(result.success,true);
  assert.match(result.redirectUrl,/^https:\/\/4poch\.com\//);
  var createCall=calls.find(function(call){
    return call.url.pathname==='/api/gateway/v1/payments'&&call.method==='POST';
  });
  assert.equal(createCall.body.amount,20);
  assert.equal(createCall.body.payment_method,'4poch_usd');
  assert.equal(createCall.body.customer_email,'owner@example.com');
  assert.equal(paymentRow.amount,20);
  assert.equal(paymentRow.order_id,result.orderId);
  assert.equal(paymentRow.payment_token,'provider-123');
});

test('rejects a user who is not an active business owner before charging',async function(){
  calls=[];
  membershipRows=[];
  var response=await payment.handler(event({plan:'annuel',businessId:'biz-1'},'staff-token'));
  assert.equal(response.statusCode,403);
  assert.equal(calls.some(function(call){return call.url.hostname==='4poch.com';}),false);
  membershipRows=[{business_id:'biz-1',user_id:'owner-1',name:'Owner',role:'owner',active:true}];
});

test('reports the HTTP status when 4Poch restricts payment creation',async function(){
  calls=[];
  gatewayCreateStatus=403;
  gatewayCreateError='Access restricted.';
  var response=await payment.handler(event({
    plan:'mensuel',
    businessId:'biz-1'
  },'owner-token'));
  var result=JSON.parse(response.body);
  assert.equal(response.statusCode,500);
  assert.equal(result.error,'4Poch refize demann lan (403): Access restricted.');
  gatewayCreateStatus=200;
  gatewayCreateError='';
});

test('verifies provider status and stored price before confirming Premium',async function(){
  calls=[];
  paymentRow={
    user_email:'owner@example.com',
    plan:'mensuel',
    amount:20,
    method:'4Poch',
    status:'pending',
    order_id:'KONEKTEM-4POCH-LOCAL',
    payment_token:'provider-123'
  };
  var response=await payment.handler({
    httpMethod:'POST',
    queryStringParameters:{action:'verify'},
    body:JSON.stringify({orderId:paymentRow.order_id,amount:0})
  });
  var result=JSON.parse(response.body);
  assert.equal(response.statusCode,200);
  assert.equal(result.status,'confirmed');
  assert.equal(result.plan,'mensuel');
  var userUpdate=calls.find(function(call){
    return call.url.pathname==='/rest/v1/konektem_users'&&call.method==='PATCH';
  });
  assert.equal(userUpdate.body.premium_plan,'mensuel');
  assert.equal(paymentRow.status,'confirmed');
});
