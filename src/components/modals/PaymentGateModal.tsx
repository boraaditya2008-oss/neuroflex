import React, { useState, useEffect } from 'react';
import {
  X,
  Wallet,
  IndianRupee,
  QrCode,
  CreditCard,
  Copy,
  Check,
  CheckCircle2,
  ChevronLeft,
  ArrowRight,
  ShieldCheck,
  Banknote,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';

export interface PaymentGateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (txId: string) => void;
  amountUsd?: number;
  clinicianId?: string;
}

export const PaymentGateModal: React.FC<PaymentGateModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  amountUsd = 2.0,
  clinicianId,
}) => {
  const [selectedMethod, setSelectedMethod] = useState<'web3' | 'upi_card'>('web3');
  const [step, setStep] = useState<'select' | 'pay'>('select');
  const [activeSubTab, setActiveSubTab] = useState<'qr' | 'card'>('qr');
  const [connectedWallet, setConnectedWallet] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [copied, setCopied] = useState(false);

  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');

  const [doctorInfo, setDoctorInfo] = useState<{
    name: string;
    algorandWallet: string;
    upiId: string;
  }>({
    name: 'Dr. Sarah Chen, PT',
    algorandWallet: 'ALGO-DOC-7X9Q4M2Z8K1L5V0WYP3TR6EEXAMPLE',
    upiId: 'neuroflex.doctor@upi',
  });

  useEffect(() => {
    async function loadDoctorDetails() {
      if (!clinicianId) return;
      try {
        const { data } = await supabase
          .from('profiles')
          .select('full_name, algorand_wallet_address, upi_id')
          .eq('id', clinicianId)
          .single();

        if (data) {
          setDoctorInfo({
            name: data.full_name || 'Dr. Specialist',
            algorandWallet: data.algorand_wallet_address || 'ALGO-DOC-7X9Q4M2Z8K1L5V0WYP3TR6EEXAMPLE',
            upiId: data.upi_id || 'neuroflex.doctor@upi',
          });
        }
      } catch (err) {
        console.warn('Using default doctor billing telemetry', err);
      }
    }
    loadDoctorDetails();
  }, [clinicianId]);

  if (!isOpen) return null;

  const inrAmount = Math.round(amountUsd * 80);
  const upiUri = `upi://pay?pa=${doctorInfo.upiId}&pn=${encodeURIComponent(
    doctorInfo.name
  )}&am=${inrAmount}&cu=INR&tn=NeuroFlex-Session`;
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiUri)}`;

  const copyDoctorAddress = (addr: string) => {
    navigator.clipboard.writeText(addr);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFinalize = (type: string) => {
    setIsProcessing(true);
    setTimeout(() => {
      setIsProcessing(false);
      onSuccess(`${type.toUpperCase()}-TXN-${Date.now()}`);
      onClose();
      setStep('select');
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden text-slate-800 border border-slate-200">
        
        {/* Top Header */}
        <div className="bg-[#183935] text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {step === 'pay' && (
              <button
                type="button"
                onClick={() => setStep('select')}
                className="p-1.5 -ml-1 rounded-full hover:bg-white/10 text-emerald-200 hover:text-white transition"
              >
                <ChevronLeft size={20} />
              </button>
            )}
            <div>
              <h2 className="text-xl font-bold leading-tight">
                {step === 'select'
                  ? 'Session Complete'
                  : selectedMethod === 'web3'
                  ? 'Web3 Wallet Payout'
                  : 'UPI / Card Payment'}
              </h2>
              <p className="text-xs text-emerald-100/80 mt-0.5">
                {step === 'select'
                  ? 'Choose how you want to pay for analysis'
                  : `Amount to pay: $${amountUsd.toFixed(2)} USD (₹${inrAmount})`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-white/10 text-slate-300 hover:text-white transition"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6">
          {step === 'select' ? (
            <div className="space-y-4">
              {/* Web3 Card */}
              <div
                onClick={() => setSelectedMethod('web3')}
                className={`p-4 rounded-2xl border-2 cursor-pointer transition flex items-start justify-between gap-3 ${
                  selectedMethod === 'web3'
                    ? 'border-emerald-700 bg-emerald-50/40 shadow-sm'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-slate-100 text-slate-700 mt-0.5">
                    <Wallet size={20} />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">Web3 Wallet (x402)</h3>
                    <p className="text-xs text-slate-500 mt-0.5 max-w-[210px]">
                      Direct on-chain micro-transfer to clinician wallet. Low fees.
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-extrabold text-slate-900 text-sm">${amountUsd.toFixed(2)} USDC</span>
                </div>
              </div>

              {/* UPI / Cards Card */}
              <div
                onClick={() => setSelectedMethod('upi_card')}
                className={`p-4 rounded-2xl border-2 cursor-pointer transition flex items-start justify-between gap-3 ${
                  selectedMethod === 'upi_card'
                    ? 'border-emerald-700 bg-emerald-50/40 shadow-sm'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-slate-100 text-slate-700 mt-0.5">
                    <IndianRupee size={20} />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">UPI / Cards</h3>
                    <p className="text-xs text-slate-500 mt-0.5 max-w-[210px]">
                      Pay easily using GPay, PhonePe, Paytm QR code or Cards.
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-extrabold text-slate-900 text-sm">₹{inrAmount}</span>
                </div>
              </div>

              {/* Continue Button */}
              <button
                type="button"
                onClick={() => setStep('pay')}
                className="w-full py-3.5 mt-2 bg-[#183935] hover:bg-[#122b28] text-white font-bold text-sm rounded-2xl flex items-center justify-center gap-2 shadow-md transition"
              >
                <span>Continue to Payment</span>
                <ArrowRight size={16} />
              </button>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-3 border-2 border-dashed border-amber-300 bg-amber-50/60 rounded-2xl text-xs font-bold text-amber-900 hover:bg-amber-100 transition"
                >
                  ⏱ Pay Later — Skip & Check Dashboard
                </button>
                <p className="text-[11px] text-center text-slate-400 mt-2">
                  Your session reps are saved. AI analysis unlocks after payment.
                </p>
              </div>
            </div>
          ) : selectedMethod === 'web3' ? (
            /* Web3 Gateway Screen */
            <div className="space-y-4">
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Doctor's Receiving Wallet:
                </span>
                <div className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-slate-200 mt-1">
                  <span className="font-mono text-xs text-emerald-800 font-semibold truncate pr-2">
                    {doctorInfo.algorandWallet}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyDoctorAddress(doctorInfo.algorandWallet)}
                    className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-800 shrink-0"
                    title="Copy doctor address"
                  >
                    {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-2">
                  Select Patient Wallet to Sign:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'Pera Wallet', label: 'Pera Algo', color: 'bg-yellow-400' },
                    { id: 'Defly Wallet', label: 'Defly Wallet', color: 'bg-blue-400' },
                    { id: 'MetaMask', label: 'MetaMask', color: 'bg-orange-400' },
                    { id: 'Coinbase', label: 'Coinbase Wallet', color: 'bg-blue-600' },
                  ].map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setConnectedWallet(w.id)}
                      className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition ${
                        connectedWallet === w.id
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-900 shadow-sm'
                          : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${w.color}`} />
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              {connectedWallet && (
                <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-xs text-emerald-900 font-medium flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-700" />
                  <span>Attached: {connectedWallet} (Ready to sign)</span>
                </div>
              )}

              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handleFinalize(connectedWallet || 'web3')}
                className="w-full py-3.5 bg-[#183935] hover:bg-[#122b28] text-white font-bold text-sm rounded-2xl flex items-center justify-center gap-2 shadow-md transition"
              >
                {isProcessing
                  ? 'Transacting On-Chain...'
                  : connectedWallet
                  ? `Pay $${amountUsd.toFixed(2)} via ${connectedWallet}`
                  : 'Connect & Pay Micro-Transfer'}
              </button>
            </div>
          ) : (
            /* UPI / Card Screen */
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('qr')}
                  className={`py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition ${
                    activeSubTab === 'qr' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  <QrCode size={14} /> Scan UPI QR
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('card')}
                  className={`py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition ${
                    activeSubTab === 'card' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  <CreditCard size={14} /> Debit / Credit Card
                </button>
              </div>

              {activeSubTab === 'qr' ? (
                <div className="flex flex-col items-center text-center space-y-3 pt-1">
                  <div className="p-3 bg-white rounded-2xl border-2 border-emerald-600/30 shadow-md">
                    <img src={qrCodeUrl} alt="UPI QR Code" className="w-40 h-40 object-contain" />
                  </div>
                  <div>
                    <span className="text-xs font-extrabold text-slate-800">
                      Scan & Pay ₹{inrAmount} via GPay, PhonePe, or Paytm
                    </span>
                    <p className="text-[11px] font-mono text-slate-500 mt-0.5">VPA: {doctorInfo.upiId}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 w-full pt-2">
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => handleFinalize('upi')}
                      className="py-2.5 px-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <CheckCircle2 size={14} /> Paid via UPI
                    </button>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => handleFinalize('cash')}
                      className="py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <Banknote size={14} className="text-amber-600" /> Pay in Cash
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1">
                      Card Number
                    </label>
                    <input
                      type="text"
                      maxLength={19}
                      placeholder="4532 •••• •••• 8920"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1">
                        Expiry (MM/YY)
                      </label>
                      <input
                        type="text"
                        maxLength={5}
                        placeholder="08/28"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1">
                        CVC / CVV
                      </label>
                      <input
                        type="password"
                        maxLength={4}
                        placeholder="•••"
                        value={cardCvc}
                        onChange={(e) => setCardCvc(e.target.value)}
                        className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => handleFinalize('card')}
                    className="w-full py-3 mt-2 bg-[#183935] hover:bg-[#122b28] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-sm transition"
                  >
                    <ShieldCheck size={15} />
                    <span>Pay ₹{inrAmount} via Secure Card</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PaymentGateModal;