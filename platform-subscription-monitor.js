const pushNotifications = require('./push-notifications');

const DAY = 24 * 60 * 60 * 1000;
const LOOKBACK = 6 * 60 * 60 * 1000;
const PAGE_SIZE = 1000;
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://mnpgapvltdrpztnjmeie.supabase.co';

function getDueEvents(users, now){
  var cutoff = now - LOOKBACK;
  var events = [];
  (Array.isArray(users) ? users : []).forEach(function(user){
    var userId = user.id == null ? user.email : String(user.id);
    if(!userId) return;
    if(user.plan === 'trial' && user.status === 'active'){
      var trialStart = new Date(user.trial_start || user.created_at || '').getTime();
      var trialDays = Number(user.trial_days) || 7;
      var trialEnd = trialStart + trialDays * DAY;
      var trialReminderAt = trialEnd - 3 * DAY;
      if(Number.isFinite(trialStart) && trialEnd <= now && trialEnd > cutoff){
        events.push({
          eventId: 'customer-trial-expired:'+userId+':'+trialEnd,
          type: 'customer_trial_expired',
          details: {email: user.email, bizname: user.bizname}
        });
        events.push({
          eventId: 'platform-trial-expired:'+userId+':'+trialEnd,
          type: 'platform_trial_expired',
          details: {email: user.email, bizname: user.bizname}
        });
      }else if(Number.isFinite(trialStart) && trialReminderAt <= now && trialReminderAt > cutoff && trialEnd > now){
        events.push({
          eventId: 'customer-trial-ending:'+userId+':'+trialEnd,
          type: 'customer_trial_ending',
          details: {email: user.email, bizname: user.bizname}
        });
      }
    }
    if(user.plan === 'premium' && user.status === 'active' && user.premium_date){
      var premiumStart = new Date(user.premium_date).getTime();
      var premiumDays = user.premium_plan === 'annuel' ? 365 : 30;
      var premiumEnd = premiumStart + premiumDays * DAY;
      var endingSoonAt = premiumEnd - 3 * DAY;
      if(Number.isFinite(premiumStart) && premiumEnd <= now && premiumEnd > cutoff){
        events.push({
          eventId: 'customer-subscription-expired:'+userId+':'+premiumEnd,
          type: 'customer_subscription_expired',
          details: {email: user.email, bizname: user.bizname, plan: user.premium_plan}
        });
        events.push({
          eventId: 'platform-subscription-expired:'+userId+':'+premiumEnd,
          type: 'platform_subscription_expired',
          details: {email: user.email, bizname: user.bizname, plan: user.premium_plan}
        });
      }else if(Number.isFinite(premiumStart) && endingSoonAt <= now && endingSoonAt > cutoff && premiumEnd > now){
        events.push({
          eventId: 'customer-subscription-ending:'+userId+':'+premiumEnd,
          type: 'customer_subscription_ending',
          details: {email: user.email, bizname: user.bizname, plan: user.premium_plan}
        });
        events.push({
          eventId: 'platform-subscription-ending:'+userId+':'+premiumEnd,
          type: 'platform_subscription_ending',
          details: {email: user.email, bizname: user.bizname, plan: user.premium_plan}
        });
      }
    }
  });
  return events;
}

async function getActiveSubscribers(){
  var serviceKey = process.env.SUPABASE_SERVICE_KEY || '';
  if(!serviceKey) throw new Error('SUPABASE_SERVICE_KEY manke.');
  var users = [];
  for(var offset = 0;; offset += PAGE_SIZE){
    var query = new URLSearchParams({
      select: 'id,email,bizname,plan,status,created_at,trial_start,trial_days,premium_date,premium_plan',
      status: 'eq.active',
      plan: 'in.(trial,premium)',
      order: 'id.asc',
      limit: String(PAGE_SIZE),
      offset: String(offset)
    });
    var response = await fetch(SUPABASE_URL+'/rest/v1/konektem_users?'+query.toString(), {
      headers: {apikey: serviceKey, Authorization: 'Bearer '+serviceKey}
    });
    if(!response.ok) throw new Error('Lekti kont pou siveyans abònman echwe ('+response.status+').');
    var rows = await response.json();
    users = users.concat(rows);
    if(rows.length < PAGE_SIZE) return users;
  }
}

exports.getDueEvents = getDueEvents;
exports.handler = async function(){
  try{
    var users = await getActiveSubscribers();
    var events = getDueEvents(users, Date.now());
    var sent = 0;
    for(var i=0;i<events.length;i++){
      var isPlatformEvent = events[i].type.indexOf('platform_') === 0;
      var result = isPlatformEvent
        ? await pushNotifications.notifyPlatformAdmins(events[i].eventId, events[i].type, events[i].details)
        : await pushNotifications.notifyCustomer(
          events[i].details.email,
          events[i].eventId,
          events[i].type,
          events[i].details
        );
      if(result.sent) sent++;
    }
    return {
      statusCode: 200,
      body: JSON.stringify({checked: users.length, due: events.length, sent: sent})
    };
  }catch(error){
    console.error('[Platform subscription monitor] Failed:', error.message);
    return {statusCode: 500, body: JSON.stringify({error: error.message})};
  }
};
