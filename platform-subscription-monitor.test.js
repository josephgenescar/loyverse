const assert = require('node:assert/strict');
const {test} = require('node:test');
const monitor = require('./platform-subscription-monitor');
const pushNotifications = require('./push-notifications');

test('selects new trial and Premium lifecycle events without old expirations',function(){
  var now=Date.parse('2027-01-01T12:00:00Z');
  function dateAt(time){return new Date(time).toISOString();}
  function monthlyUser(id, expiry){
    return {
      id:id,
      email:id+'@example.com',
      bizname:'Boutique '+id,
      status:'active',
      plan:'premium',
      premium_plan:'mensuel',
      premium_date:dateAt(expiry-30*24*60*60*1000)
    };
  }
  var users=[
    {
      id:'trial-ending',
      email:'ending@example.com',
      status:'active',
      plan:'trial',
      trial_days:7,
      created_at:dateAt(now-4*24*60*60*1000-60*60*1000)
    },
    {
      id:'trial-recent',
      email:'trial@example.com',
      bizname:'Trial Shop',
      status:'active',
      plan:'trial',
      trial_days:7,
      created_at:dateAt(now-7*24*60*60*1000-60*60*1000)
    },
    {
      id:'trial-old',
      email:'old@example.com',
      status:'active',
      plan:'trial',
      trial_days:7,
      created_at:dateAt(now-7*24*60*60*1000-8*60*60*1000)
    },
    monthlyUser('premium-ending',now+3*24*60*60*1000-60*60*1000),
    monthlyUser('premium-ended',now-60*60*1000)
  ];

  var events=monitor.getDueEvents(users,now);
  assert.deepEqual(events.map(function(event){return event.type;}),[
    'customer_trial_ending',
    'customer_trial_expired',
    'platform_trial_expired',
    'customer_subscription_ending',
    'platform_subscription_ending',
    'customer_subscription_expired',
    'platform_subscription_expired'
  ]);
  assert.equal(events[0].details.email,'ending@example.com');
  assert.equal(events[1].details.email,'trial@example.com');
});

test('sends due lifecycle events to customers and preserves platform admin alerts',async function(){
  var originalFetch=global.fetch;
  var originalNotifyCustomer=pushNotifications.notifyCustomer;
  var originalNotifyPlatformAdmins=pushNotifications.notifyPlatformAdmins;
  var customerCalls=[];
  var platformCalls=[];
  var now=Date.now();
  process.env.SUPABASE_SERVICE_KEY='service-test-key';
  global.fetch=async function(){
    return {
      ok:true,
      status:200,
      json:async function(){
        return [{
          id:'trial-id',
          email:'customer@example.com',
          status:'active',
          plan:'trial',
          trial_days:7,
          created_at:new Date(now-7*24*60*60*1000-60*60*1000).toISOString()
        }];
      }
    };
  };
  pushNotifications.notifyCustomer=async function(email,eventId,type,details){
    customerCalls.push({email:email,eventId:eventId,type:type,details:details});
    return {sent:1};
  };
  pushNotifications.notifyPlatformAdmins=async function(eventId,type,details){
    platformCalls.push({eventId:eventId,type:type,details:details});
    return {sent:1};
  };
  try{
    var result=await monitor.handler();
    assert.equal(result.statusCode,200);
    assert.equal(JSON.parse(result.body).due,2);
    assert.equal(JSON.parse(result.body).sent,2);
    assert.equal(customerCalls.length,1);
    assert.equal(customerCalls[0].email,'customer@example.com');
    assert.equal(customerCalls[0].type,'customer_trial_expired');
    assert.equal(platformCalls.length,1);
    assert.equal(platformCalls[0].type,'platform_trial_expired');
  }finally{
    global.fetch=originalFetch;
    pushNotifications.notifyCustomer=originalNotifyCustomer;
    pushNotifications.notifyPlatformAdmins=originalNotifyPlatformAdmins;
  }
});
