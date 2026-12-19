/**
 * Member 1 - Module 3: the Stripe API calls we use (test mode only, no SDK, plain HTTP).
 *  1. createCheckout - create a Checkout Session, returns the Stripe-hosted payment page URL
 *  2. getCheckout    - ask Stripe what really happened to that session (paid? how much?)
 *  3. expireCheckout - close an unpaid session so it can no longer be paid
 *  4. refund         - refund a successful payment
 * Docs: https://docs.stripe.com/api/checkout/sessions
 */
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const BASE = 'https://api.stripe.com/v1';

async function call(method, path, fields, headers = {}) {
  // academic project: refuse live keys so real money can never be charged
  if (!env.stripeSecretKey.startsWith('sk_test_')) {
    throw new ApiError(503, 'Online payment is not configured (set STRIPE_SECRET_KEY=sk_test_... in backend/.env)');
  }
  let res;
  let data;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Bearer ${env.stripeSecretKey}`, ...headers },
      body: fields && new URLSearchParams(fields), // Stripe takes form fields, not JSON
    });
    data = await res.json();
  } catch {
    throw new ApiError(502, 'Could not reach the payment gateway, please try again');
  }
  if (!res.ok) throw new ApiError(502, `Payment gateway error: ${data.error?.message || res.status}`);
  return data;
}

/** Returns { id, url }. Stripe counts money in the smallest unit: Tk 100.50 -> 10050 poisha. */
const createCheckout = ({ tranId, amount, productName, email, successUrl, cancelUrl }) =>
  call('POST', '/checkout/sessions', {
    mode: 'payment',
    'allowed_payment_method_types[0]': 'card',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'bdt',
    'line_items[0][price_data][unit_amount]': String(Math.round(amount * 100)),
    'line_items[0][price_data][product_data][name]': productName,
    client_reference_id: tranId, // our transaction ID, returned by getCheckout
    customer_email: email,
    success_url: successUrl,
    cancel_url: cancelUrl,
  });

/** Returns { status: 'open' | 'complete' | 'expired', payment_status, amount_total, currency, client_reference_id, payment_intent } */
const getCheckout = (sessionId) =>
  call('GET', `/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=payment_intent.latest_charge`);

const expireCheckout = (sessionId) => call('POST', `/checkout/sessions/${encodeURIComponent(sessionId)}/expire`);

/** Full refund. The idempotency key means a repeated click can never refund twice. */
const refund = (paymentIntentId, key) =>
  call('POST', '/refunds', { payment_intent: paymentIntentId }, { 'Idempotency-Key': `refund-${key}` });

module.exports = { createCheckout, getCheckout, expireCheckout, refund };
