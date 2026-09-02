-- ==============================================================================
-- NeuroFlex - Multi-Gateway Subscription System
-- ==============================================================================

-- 1. DOCTOR_PAYMENT_ACCOUNTS Table
CREATE TABLE IF NOT EXISTS public.doctor_payment_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id UUID REFERENCES public.clinician_profiles(id) ON DELETE CASCADE,
  gateway TEXT NOT NULL CHECK (gateway IN ('razorpay', 'stripe', 'paypal')),
  connected_account_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_kyc' CHECK (status IN ('pending_kyc', 'active')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE(doctor_id, gateway)
);

-- 2. SUBSCRIPTIONS Table
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID REFERENCES public.patient_profiles(id) ON DELETE CASCADE,
  doctor_id UUID REFERENCES public.clinician_profiles(id) ON DELETE CASCADE,
  gateway TEXT NOT NULL CHECK (gateway IN ('razorpay', 'stripe', 'paypal')),
  gateway_subscription_id TEXT NOT NULL UNIQUE,
  amount NUMERIC NOT NULL,
  commission_percent NUMERIC NOT NULL DEFAULT 15.0,
  status TEXT NOT NULL DEFAULT 'incomplete' CHECK (status IN ('incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid')),
  current_period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. SUBSCRIPTION_PAYMENTS Table
CREATE TABLE IF NOT EXISTS public.subscription_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID REFERENCES public.subscriptions(id) ON DELETE CASCADE,
  gateway TEXT NOT NULL CHECK (gateway IN ('razorpay', 'stripe', 'paypal')),
  gateway_payment_id TEXT NOT NULL UNIQUE,
  gross_amount NUMERIC NOT NULL,
  platform_commission NUMERIC NOT NULL,
  doctor_payout_amount NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'succeeded' CHECK (status IN ('requires_payment_method', 'requires_confirmation', 'requires_action', 'processing', 'requires_capture', 'canceled', 'succeeded', 'failed')),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_doc_payments_doctor ON public.doctor_payment_accounts(doctor_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_patient ON public.subscriptions(patient_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_doctor ON public.subscriptions(doctor_id);
CREATE INDEX IF NOT EXISTS idx_sub_payments_sub ON public.subscription_payments(subscription_id);

-- Enable RLS
ALTER TABLE public.doctor_payment_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any
DROP POLICY IF EXISTS "doc_payments_select" ON public.doctor_payment_accounts;
DROP POLICY IF EXISTS "doc_payments_insert" ON public.doctor_payment_accounts;
DROP POLICY IF EXISTS "doc_payments_update" ON public.doctor_payment_accounts;
DROP POLICY IF EXISTS "subscriptions_select" ON public.subscriptions;
DROP POLICY IF EXISTS "sub_payments_select" ON public.subscription_payments;

-- RLS Policies
-- Doctors can see their own payment accounts. Patients can see active payment accounts of all doctors (to know what gateways to show).
CREATE POLICY "doc_payments_select"
  ON public.doctor_payment_accounts
  FOR SELECT
  USING (
    doctor_id = auth.uid() OR
    status = 'active'
  );

-- Doctors can manage their own payment accounts
CREATE POLICY "doc_payments_insert"
  ON public.doctor_payment_accounts
  FOR INSERT
  WITH CHECK (doctor_id = auth.uid());

CREATE POLICY "doc_payments_update"
  ON public.doctor_payment_accounts
  FOR UPDATE
  USING (doctor_id = auth.uid());

-- Subscriptions can be seen by the patient who owns them, or the doctor who is assigned.
CREATE POLICY "subscriptions_select"
  ON public.subscriptions
  FOR SELECT
  USING (
    patient_id = auth.uid() OR
    doctor_id = auth.uid()
  );

-- Subscription payments can be seen by the patient or doctor involved.
CREATE POLICY "sub_payments_select"
  ON public.subscription_payments
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.subscriptions s
      WHERE s.id = subscription_payments.subscription_id
      AND (s.patient_id = auth.uid() OR s.doctor_id = auth.uid())
    )
  );

-- Note: Insert and Update on subscriptions and subscription_payments will be handled strictly by the secure backend webhook handlers via service role key bypass, not by RLS.
