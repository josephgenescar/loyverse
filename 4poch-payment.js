// Netlify wrapper implementation pou Gateway 4Poch.

const https = require('https');
const crypto = require('crypto');
const { URL } = require('url');
const pushNotifications = require('./push-notifications');

var SUPA_URL = process.env.SUPABASE_URL || 'https://mnpgapvltdrpztnjmeie.supabase.co';
var SUPA_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY || '';
var API_BASE = 'https://4poch.com/api';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};

function gatewayHeaders(){
  var apiKey = process.env.FPOCH_API_KEY || process.env.FPOCH_SANDBOX_API_KEY || process.env.FOURPOCH_API_KEY || '';
  var secretKey = process.env.FPOCH_SECRET_KEY || process.env.FPOCH_SANDBOX_SECRET_KEY || process.env.FOURPOCH_SECRET_KEY || '';
  if(!apiKey || !secretKey){
    throw new Error('FPOCH_API_KEY ak FPOCH_SECRET_KEY manke nan Netlify environment variables');
  }
  return {
    'X-API-Key': apiKey,
    'X-Secret-Key': secretKey,
    'Content-Type': 'application/json'
  };
}

function gatewayRequest(method, path, body){
  var url = new URL(API_BASE + path);
  var payload = body ? JSON.stringify(body) : '';
  return new Promise(function(resolve, reject){
    var req = https.request({
      hostname: url.hostname,
      path: url.pathname + url.search,
      method: method,
      headers: Object.assign({}, gatewayHeaders(), payload ? {'Content-Length': Buffer.byteLength(payload)} : {})
    }, function(res){
      var data = '';
      res.on('data', function(chunk){ data += chunk; });
      res.on('end', function(){
        try{ resolve({status: res.statusCode, data: JSON.parse(data)}); }
        catch(e){ resolve({status: res.statusCode, data: data}); }
      });
    });
    req.on('error', reject);
    req.setTimeout(15000, function(){
      req.destroy();
      reject(new Error('Timeout API 4Poch'));
    });
    if(payload) req.write(payload);
    req.end();
  });
}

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
      res.on('end', function(){
        try{ resolve(JSON.parse(data)); } catch(e){ resolve(data); }
      });
    });
    req.on('error', function(){ resolve(null); });
    if(payload) req.write(payload);
    req.end();
  });
}

async function activatePremium(email, plan, paymentId){
  if(!email) return;
  await supabaseRequest('/rest/v1/konektem_users?email=eq.' + encodeURIComponent(email), 'PATCH', {
    plan: 'premium',
    status: 'active',
    premium_date: new Date().toISOString(),
    premium_plan: plan,
    premium_order_id: paymentId
  });
}

exports.handler = async function(event){
  if(event.httpMethod === 'OPTIONS'){
    return {statusCode: 200, headers: CORS, body: ''};
  }
  var action = event.queryStringParameters && event.queryStringParameters.action;
  try{
    var body = JSON.parse(event.body || '{}');
    if(event.httpMethod === 'POST' && (!action || action === 'create')){
      var email = body.email || '';
      var plan = body.plan === 'annuel' ? 'annuel' : 'mensuel';
      var amount = plan === 'annuel' ? 100 : 20;
      var source = String(body.site || body.source || 'Konektem').replace(/[^a-z0-9_-]/gi, '').slice(0, 12).toUpperCase() || 'KONEKTEM';
      var siteUrl = process.env.SITE_URL || 'https://konektem.netlify.app';
      var orderId = source + '-4POCH-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();

      var result = await gatewayRequest('POST', '/gateway/v1/payments', {
        amount: amount,
        currency: 'USD',
        payment_method: '4poch_usd',
        redirect_url: siteUrl + '/payment-return.html?provider=4poch&order=' + encodeURIComponent(orderId) + '&email=' + encodeURIComponent(email) + '&plan=' + plan,
        cancel_url: siteUrl + '/payment-return.html?provider=4poch&cancelled=1&order=' + encodeURIComponent(orderId),
        customer_email: email,
        description: orderId
      });

      if(result.status !== 200 && result.status !== 201){
        throw new Error(result.data && result.data.message ? result.data.message : '4Poch payment echwe');
      }
      var payment = result.data && result.data.data;
      if(!payment || !payment.checkout_url){
        throw new Error('4Poch pa retounen checkout_url');
      }

      await supabaseRequest('/rest/v1/konektem_payments', 'POST', {
        user_email: email,
        plan: plan,
        amount: amount,
        method: '4Poch',
        status: 'pending',
        order_id: payment.payment_id,
        payment_token: payment.payment_id,
        created_at: new Date().toISOString()
      });

      return {
        statusCode: 200,
        headers: Object.assign({}, CORS, {'Content-Type': 'application/json'}),
        body: JSON.stringify({
          success: true,
          redirectUrl: payment.checkout_url,
          orderId: payment.payment_id,
          source: source
        })
      };
    }

    if(event.httpMethod === 'POST' && action === 'verify'){
      var paymentId = body.orderId || body.paymentId || '';
      if(!paymentId) throw new Error('paymentId manke');
      var statusResult = await gatewayRequest('GET', '/gateway/v1/payments/' + encodeURIComponent(paymentId));
      var payment = statusResult.data && statusResult.data.data;
      if(statusResult.status !== 200 || !payment){
        throw new Error('Verifikasyon 4Poch echwe');
      }
      if(payment.status === 'completed'){
        await supabaseRequest('/rest/v1/konektem_payments?order_id=eq.' + encodeURIComponent(paymentId), 'PATCH', {
          status: 'confirmed',
          transaction_id: payment.payment_id,
          confirmed_at: new Date().toISOString()
        });
        await activatePremium(body.email || '', body.plan || 'mensuel', paymentId);
        await pushNotifications.notifyPlatformAdmins('platform-payment:'+paymentId,'platform_payment',{
          paymentId: paymentId,
          amount: payment.amount || 0,
          currency: 'USD',
          email: body.email || '',
          plan: body.plan || 'mensuel'
        }).catch(function(error){console.warn('[4Poch] Platform payment push failed:',error.message);});
        return {
          statusCode: 200,
          headers: Object.assign({}, CORS, {'Content-Type': 'application/json'}),
          body: JSON.stringify({success: true, status: 'confirmed', transactionId: payment.payment_id})
        };
      }
      return {
        statusCode: 200,
        headers: Object.assign({}, CORS, {'Content-Type': 'application/json'}),
        body: JSON.stringify({success: false, status: payment.status || 'pending', message: 'Peman pa ankò konfime'})
      };
    }
    return {statusCode: 400, headers: CORS, body: JSON.stringify({error: 'Action enkoni'})};
  }catch(err){
    console.error('[4poch-payment] Error:', err.message);
    return {statusCode: 500, headers: CORS, body: JSON.stringify({success: false, error: err.message})};
  }
};
