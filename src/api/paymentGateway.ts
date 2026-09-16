import Stripe from 'stripe';
import Razorpay from 'razorpay';
import paypal from '@paypal/checkout-server-sdk';
import { supabase } from '../lib/supabase.ts'; // Assuming supabase client runs with service role in backend

// Initialize SDKs (using dummy keys if env not set for demo purposes)
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_123', {
  apiVersion: '2023-10-16' as any,
});

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || 'rzp_test_123',
  key_secret: process.env.RAZORPAY_KEY_SECRET || 'secret',
});

// PayPal Environment
const clientId = process.env.PAYPAL_CLIENT_ID || 'sb';
const clientSecret = process.env.PAYPAL_CLIENT_SECRET || 'secret';
const environment = new paypal.core.SandboxEnvironment(clientId, clientSecret);
const paypalClient = new paypal.core.PayPalHttpClient(environment);

const COMMISSION_PERCENT = 15;

/**
 * Handle Doctor Onboarding
 */
export async function handlePaymentOnboard(reqBody: any) {
  const { doctorId, gateway } = reqBody;

  if (gateway === 'stripe') {
    // 1. Create a Stripe Express Account
    const account = await stripe.accounts.create({
      type: 'express',
      capabilities: { transfers: { requested: true } },
    });

    // 2. Save pending account to DB
    await supabase.from('doctor_payment_accounts').upsert({
      doctor_id: doctorId,
      gateway: 'stripe',
      connected_account_id: account.id,
      status: 'pending_kyc'
    }, { onConflict: 'doctor_id, gateway' });

    // 3. Create Account Link for UI redirection
    const accountLink = await stripe.accountLinks.create({
      account: account.id,
      refresh_url: `${process.env.PUBLIC_URL || 'http://localhost:5173'}/clinician/dashboard?gateway=stripe&status=refresh`,
      return_url: `${process.env.PUBLIC_URL || 'http://localhost:5173'}/clinician/dashboard?gateway=stripe&status=return`,
      type: 'account_onboarding',
    });

    return { status: 200, body: { url: accountLink.url } };
  }

  if (gateway === 'razorpay') {
    // Razorpay Route uses linked accounts. In real-world, we call Razorpay API to create a linked account.
    // For demo, we mock it.
    const mockAccountId = `acc_rzp_${crypto.randomUUID()}`;
    await supabase.from('doctor_payment_accounts').upsert({
      doctor_id: doctorId,
      gateway: 'razorpay',
      connected_account_id: mockAccountId,
      status: 'active' // Auto-active for demo
    }, { onConflict: 'doctor_id, gateway' });

    return { status: 200, body: { url: `${process.env.PUBLIC_URL || 'http://localhost:5173'}/clinician/dashboard?gateway=razorpay&status=success` } };
  }

  if (gateway === 'paypal') {
    // PayPal Partner Onboarding URL generation.
    const mockAccountId = `acc_pp_${crypto.randomUUID()}`;
    await supabase.from('doctor_payment_accounts').upsert({
      doctor_id: doctorId,
      gateway: 'paypal',
      connected_account_id: mockAccountId,
      status: 'active'
    }, { onConflict: 'doctor_id, gateway' });

    return { status: 200, body: { url: `${process.env.PUBLIC_URL || 'http://localhost:5173'}/clinician/dashboard?gateway=paypal&status=success` } };
  }

  return { status: 400, body: { error: 'Invalid gateway' } };
}

/**
 * Handle Patient Checkout Subscription Creation
 */
export async function handleSubscribe(reqBody: any) {
  const { patientId, doctorId, gateway, amount } = reqBody;

  // 1. Check if doctor has this gateway active
  const { data: docAccounts } = await supabase
    .from('doctor_payment_accounts')
    .select('*')
    .eq('doctor_id', doctorId)
    .eq('gateway', gateway)
    .eq('status', 'active');

  if (!docAccounts || docAccounts.length === 0) {
    return { status: 400, body: { error: 'Doctor has not connected this payment gateway.' } };
  }

  const docAccount = docAccounts[0];
  const feeAmount = Math.round(amount * (COMMISSION_PERCENT / 100)); // e.g., cents
  const returnUrl = `${process.env.PUBLIC_URL || 'http://localhost:5173'}/patient/dashboard?subscription=success`;

  if (gateway === 'stripe') {
    // Create Stripe Checkout Session
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: { name: 'NeuroFlex Monthly Tele-Rehab' },
          unit_amount: amount,
          recurring: { interval: 'month' },
        },
        quantity: 1,
      }],
      payment_intent_data: {
        application_fee_amount: feeAmount,
        transfer_data: {
          destination: docAccount.connected_account_id,
        },
      },
      success_url: returnUrl,
      cancel_url: `${process.env.PUBLIC_URL || 'http://localhost:5173'}/patient/dashboard?subscription=cancel`,
    });

    // Save pending subscription intent to DB
    await supabase.from('subscriptions').insert({
      patient_id: patientId,
      doctor_id: doctorId,
      gateway: 'stripe',
      gateway_subscription_id: session.id, // We'll update this to real sub ID in webhook
      amount: amount / 100, // DB stores standard currency unit
      commission_percent: COMMISSION_PERCENT,
      status: 'incomplete'
    });

    return { status: 200, body: { url: session.url } };
  }

  if (gateway === 'razorpay') {
    // Mock Razorpay subscription link
    const subId = `sub_rzp_${crypto.randomUUID()}`;
    await supabase.from('subscriptions').insert({
      patient_id: patientId,
      doctor_id: doctorId,
      gateway: 'razorpay',
      gateway_subscription_id: subId,
      amount: amount / 100,
      commission_percent: COMMISSION_PERCENT,
      status: 'active' // Auto-active for demo UI purposes
    });

    return { status: 200, body: { url: returnUrl } };
  }

  if (gateway === 'paypal') {
    // Mock PayPal approval link
    const subId = `sub_pp_${crypto.randomUUID()}`;
    await supabase.from('subscriptions').insert({
      patient_id: patientId,
      doctor_id: doctorId,
      gateway: 'paypal',
      gateway_subscription_id: subId,
      amount: amount / 100,
      commission_percent: COMMISSION_PERCENT,
      status: 'active'
    });

    return { status: 200, body: { url: returnUrl } };
  }

  return { status: 400, body: { error: 'Unsupported gateway' } };
}

/**
 * Unified Webhook Handler
 */
export async function handleWebhook(gateway: string, payload: any) {
  // In a real app, verify webhook signatures here.
  
  if (gateway === 'stripe') {
    const event = payload; // Assuming payload is already parsed
    
    if (event.type === 'invoice.paid') {
      const invoice = event.data.object;
      const gross = invoice.amount_paid / 100;
      const commission = gross * (COMMISSION_PERCENT / 100);
      const doctorPayout = gross - commission;

      // Find subscription ID in DB to link
      const { data: subData } = await supabase
        .from('subscriptions')
        .select('id')
        .eq('gateway_subscription_id', invoice.subscription)
        .single();

      if (subData) {
        await supabase.from('subscription_payments').insert({
          subscription_id: subData.id,
          gateway: 'stripe',
          gateway_payment_id: invoice.payment_intent,
          gross_amount: gross,
          platform_commission: commission,
          doctor_payout_amount: doctorPayout,
          status: 'succeeded'
        });
      }
    }
  }

  // Handle razorpay and paypal webhooks similarly...
  // (Omitted for brevity, follows same pattern)

  return { status: 200, body: { success: true } };
}
