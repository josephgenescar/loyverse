const https = require('https');
const crypto = require('crypto');
const { URL } = require('url');
const pushNotifications = require('./push-notifications');

var SUPA_URL = process.env.SUPABASE_URL || 'https://mnpgapvltdrpztnjmeie.supabase.co';
var SUPA_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY || '';

function supabaseRequest(path, method, body){
  if(!SUPA_KEY) return Promise.resolve(null);
  var url = new URL(SUPA_URL + path);
  var payload = body ? JSON.stringify(body) : '';
  return new Promise(function(resolve){
    var req = https.request({
      hostname: url.hostname,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'apikey': SUPA_KEY,
        'Authorization': 'Bearer ' + SUPA_KEY,
        'Content-Type': 'application/json',
        ...(payload ? {'Content-Length': Buffer.byteLength(payload)} : {})
      }
    }, function(res){
      var data = '';
      res.on('data', function(chunk){ data += chunk; });
      res.on('end', function(){ resolve(data); });
    });
    req.on('error', function(){ resolve(null); });
    if(payload) req.write(payload);
    req.end();
  });
}

async function findPayment(paymentId){
  if(!SUPA_KEY) return null;
  var url = new URL(SUPA_URL + '/rest/v1/konektem_payments?order_id=eq.' + encodeURIComponent(paymentId) + '&select=user_email,plan&limit=1');
  return new Promise(function(resolve){
    var req = https.request({
      hostname: url.hostname,
      path: url.pathname + url.search,
      method: 'GET',
      headers: {'apikey': SUPA_KEY, 'Authorization': 'Bearer ' + SUPA_KEY}
    }, function(res){
      var data = '';
      res.on('data', function(chunk){ data += chunk; });
      res.on('end', function(){
        try{
          var rows = JSON.parse(data);
          resolve(Array.isArray(rows) && rows.length ? rows[0] : null);
        }catch(e){ resolve(null); }
      });
    });
    req.on('error', function(){ resolve(null); });
    req.end();
  });
}

exports.handler = async function(event){
  if(event.httpMethod === 'OPTIONS'){
    return {statusCode: 200, body: ''};
  }
  var secret = process.env.FPOCH_SECRET_KEY || process.env.FPOCH_SANDBOX_SECRET_KEY || process.env.FOURPOCH_SECRET_KEY || '';
  if(!secret){
    return {statusCode: 500, body: JSON.stringify({error: 'FPOCH secret key manke'})};
  }

  try{
    var payload = JSON.parse(event.body || '{}');
    var signature = payload.signature || '';
    var unsigned = Object.assign({}, payload);
    delete unsigned.signature;
    var candidates = [
      crypto.createHmac('sha256', secret).update(event.body || '').digest('hex'),
      crypto.createHmac('sha256', secret).update(JSON.stringify(unsigned)).digest('hex')
    ];
    if(!candidates.includes(signature)){
      return {statusCode: 401, body: JSON.stringify({error: 'Signature 4Poch pa valab'})};
    }

    var paymentId = payload.payment_id || '';
    if(!paymentId) return {statusCode: 400, body: JSON.stringify({error: 'payment_id manke'})};

    if(payload.event === 'payment.completed' || payload.status === 'completed'){
      await supabaseRequest('/rest/v1/konektem_payments?order_id=eq.' + encodeURIComponent(paymentId), 'PATCH', {
        status: 'confirmed',
        transaction_id: paymentId,
        confirmed_at: new Date().toISOString()
      });
      var payment = await findPayment(paymentId);
      if(payment && payment.user_email){
        await supabaseRequest('/rest/v1/konektem_users?email=eq.' + encodeURIComponent(payment.user_email), 'PATCH', {
          plan: 'premium',
          status: 'active',
          premium_date: new Date().toISOString(),
          premium_plan: payment.plan || 'mensuel',
          premium_order_id: paymentId
        });
      }
      await pushNotifications.notifyPlatformAdmins('platform-payment:'+paymentId,'platform_payment',{
        paymentId: paymentId,
        amount: payload.amount || 0,
        currency: 'USD',
        email: payment && payment.user_email || '',
        plan: payment && payment.plan || 'mensuel'
      }).catch(function(error){console.warn('[4Poch webhook] Platform payment push failed:',error.message);});
    }
    return {statusCode: 200, body: JSON.stringify({success: true})};
  }catch(err){
    console.error('[4poch-webhook] Error:', err.message);
    return {statusCode: 500, body: JSON.stringify({error: err.message})};
  }
};
