const assert = require('node:assert/strict');
const {test} = require('node:test');
const monitor = require('./platform-subscription-monitor');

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
    'platform_trial_expired',
    'platform_subscription_ending',
    'platform_subscription_expired'
  ]);
  assert.equal(events[0].details.email,'trial@example.com');
});
