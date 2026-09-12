import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { 
  fetchPatientDashboardStats, 
  getLastSessionSummary, 
  clearLastSessionSummary 
} from '../lib/sessionService';
import type { PatientDashboardStats, SessionSummaryResult } from '../lib/sessionService';
import { 
  fetchAvailableClinicians, 
  assignClinicianToPatient, 
  type ClinicianOption 
} from '../lib/clinicianService';
import { 
  Play, 
  MessageSquare, 
  Calendar, 
  Target, 
  Award, 
  TrendingUp, 
  Sparkles, 
  Stethoscope, 
  CheckCircle2, 
  Info, 
  ShieldCheck, 
  Flame, 
  Bell, 
  X, 
  ArrowRight, 
  Zap, 
  Activity,
  AlertTriangle,
  UserCheck,
  CreditCard,
  Building2,
  Banknote,
  QrCode,
  Check,
  Copy
} from 'lucide-react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  ReferenceLine 
} from 'recharts';
import { MessageModal } from '../components/modals/MessageModal';
import { AppointmentModal } from '../components/modals/AppointmentModal';
import { ExerciseLaunchModal } from '../components/modals/ExerciseLaunchModal';

// ============================================================================
// Complete Multi-Gateway Care Subscription Modal (Self-Contained)
// ============================================================================
interface SubscribeToCareModalProps {
  isOpen: boolean;
  onClose: () => void;
  monthlyFeeInr?: number;
  doctorName?: string;
  doctorUpiId?: string;
  onSuccess?: (planName: string, txId: string) => void;
}

const SubscribeToCareModal: React.FC<SubscribeToCareModalProps> = ({
  isOpen,
  onClose,
  monthlyFeeInr = 3999,
  doctorName = 'Dr. Sarah Chen, PT',
  doctorUpiId = 'neuroflex.care@upi',
  onSuccess,
}) => {
  const [activeMethod, setActiveMethod] = useState<'upi' | 'card' | 'bank' | 'cash'>('upi');
  const [isProcessing, setIsProcessing] = useState(false);
  const [copied, setCopied] = useState(false);

  // Card Form State
  const [cardName, setCardName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');

  // Bank Wire Form State
  const [patientBank, setPatientBank] = useState('');
  const [utrNumber, setUtrNumber] = useState('');

  if (!isOpen) return null;

  const inrFormatted = monthlyFeeInr.toLocaleString('en-IN');
  const upiUri = `upi://pay?pa=${doctorUpiId}&pn=${encodeURIComponent(doctorName)}&am=${monthlyFeeInr}&cu=INR&tn=Care-Plan`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiUri)}`;

  const handlePay = (method: string) => {
    setIsProcessing(true);
    setTimeout(() => {
      setIsProcessing(false);
      const tx = `${method.toUpperCase()}-CARE-${Date.now()}`;
      if (onSuccess) {
        onSuccess('Unlimited Tele-Rehab Monthly Care', tx);
      }
      onClose();
    }, 900);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
        
        {/* Modal Header */}
        <div className="bg-[#183935] text-white p-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
              <Sparkles size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white leading-tight">Subscribe to Care</h3>
              <p className="text-xs text-emerald-100/75 mt-0.5">Continuous Clinical Tele-Rehab Plan</p>
            </div>
          </div>
          <button 
            type="button" 
            onClick={onClose} 
            className="text-slate-300 hover:text-white p-1.5 rounded-full hover:bg-white/10 transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Plan Header */}
        <div className="bg-slate-50 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Selected Care Plan</span>
            <span className="text-xs font-bold text-slate-800">Monthly Continuous Rehabilitation</span>
          </div>
          <div className="text-right">
            <span className="text-lg font-black text-emerald-800">₹{inrFormatted}</span>
            <span className="text-[11px] text-slate-400 font-medium"> / mo</span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-2">
              Select Payment Method:
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: 'upi', label: 'UPI / QR', icon: QrCode },
                { id: 'card', label: 'Card', icon: CreditCard },
                { id: 'bank', label: 'Net Bank', icon: Building2 },
                { id: 'cash', label: 'Cash Desk', icon: Banknote },
              ].map((m) => {
                const Icon = m.icon;
                const isSelected = activeMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActiveMethod(m.id as any)}
                    className={`p-2.5 rounded-2xl border text-center flex flex-col items-center gap-1 text-xs transition cursor-pointer ${
                      isSelected
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-900 font-bold shadow-sm'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon size={16} className={isSelected ? 'text-emerald-700' : 'text-slate-400'} />
                    <span className="text-[11px]">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* UPI Gateway */}
          {activeMethod === 'upi' && (
            <div className="flex flex-col items-center text-center space-y-3 pt-1">
              <div className="p-3 bg-white rounded-2xl border-2 border-emerald-600/30 shadow-sm">
                <img src={qrUrl} alt="UPI QR" className="w-36 h-36 object-contain" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800">Scan to Pay ₹{inrFormatted}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Compatible with Google Pay, PhonePe, Paytm, and BHIM</p>
              </div>
              <div className="w-full bg-slate-50 p-2.5 rounded-xl border flex items-center justify-between text-xs">
                <span className="font-mono text-slate-700 font-semibold">{doctorUpiId}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(doctorUpiId);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-semibold flex items-center gap-1 hover:bg-slate-100 transition cursor-pointer"
                >
                  {copied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePay('upi')}
                className="w-full py-3 bg-[#183935] hover:bg-[#122b28] text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer"
              >
                {isProcessing ? 'Verifying Telemetry...' : 'I Have Paid via UPI — Activate Plan'}
              </button>
            </div>
          )}

          {/* Card Gateway */}
          {activeMethod === 'card' && (
            <div className="space-y-3 pt-1">
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1">Cardholder Name</label>
                <input
                  type="text"
                  placeholder="e.g. Card Holder"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  className="w-full p-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1">Card Number</label>
                <input
                  type="text"
                  placeholder="5241 0000 0000 9840"
                  maxLength={19}
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                  className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1">Expiry</label>
                  <input
                    type="text"
                    placeholder="MM/YY"
                    maxLength={5}
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                    className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase text-slate-500 block mb-1">CVC / CVV</label>
                  <input
                    type="password"
                    placeholder="•••"
                    maxLength={4}
                    value={cardCvc}
                    onChange={(e) => setCardCvc(e.target.value)}
                    className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePay('card')}
                className="w-full py-3 bg-[#183935] hover:bg-[#122b28] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
              >
                <ShieldCheck size={16} />
                <span>{isProcessing ? 'Processing Card...' : `Pay ₹${inrFormatted}/mo & Subscribe`}</span>
              </button>
            </div>
          )}

          {/* Bank Wire Gateway */}
          {activeMethod === 'bank' && (
            <div className="space-y-3 pt-1 text-xs">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1 font-mono text-[11px]">
                <p><strong>Beneficiary:</strong> NeuroFlex Tele-Rehab Ltd</p>
                <p><strong>A/C No:</strong> 50200084729104</p>
                <p><strong>IFSC:</strong> HDFC0001245 (HDFC Bank)</p>
              </div>
              <input
                type="text"
                placeholder="Your Bank Name (Sender)"
                value={patientBank}
                onChange={(e) => setPatientBank(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700 text-xs"
              />
              <input
                type="text"
                placeholder="12-digit UTR or Reference Number"
                value={utrNumber}
                onChange={(e) => setUtrNumber(e.target.value)}
                className="w-full p-2.5 font-mono rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700 text-xs"
              />
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePay('bank')}
                className="w-full py-3 bg-[#183935] hover:bg-[#122b28] text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer"
              >
                {isProcessing ? 'Submitting Transfer...' : 'Submit Bank Details & Subscribe'}
              </button>
            </div>
          )}

          {/* Cash Gateway */}
          {activeMethod === 'cash' && (
            <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 text-xs text-amber-950 space-y-3">
              <p className="font-bold text-amber-900 flex items-center gap-1.5">
                <Banknote size={16} className="text-amber-700" /> Pay In-Person at Clinical Reception
              </p>
              <p className="leading-relaxed text-amber-900/90">
                Activate your subscription now and settle <strong>₹{inrFormatted}</strong> in cash at the clinic desk during your next rehabilitation session.
              </p>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePay('cash')}
                className="w-full py-3 bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-xl shadow-md transition cursor-pointer"
              >
                {isProcessing ? 'Generating Invoice...' : 'Generate Cash Invoice & Activate'}
              </button>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 border-t flex justify-end shrink-0">
          <button 
            type="button" 
            onClick={onClose} 
            className="text-xs font-bold text-slate-600 hover:text-slate-800 cursor-pointer"
          >
            Cancel
          </button>
        </div>

      </div>
    </div>
  );
};

// ============================================================================
// Main PatientDashboard Component
// ============================================================================
export const PatientDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { profile, user } = useAuth();
  
  const effectivePatientId = profile?.id || user?.id || 'p-001';

  const [loading, setLoading] = useState<boolean>(true);
  const [dashboardStats, setDashboardStats] = useState<PatientDashboardStats | null>(null);
  const [lastSummary, setLastSummary] = useState<SessionSummaryResult | null>(null);

  const [availableClinicians, setAvailableClinicians] = useState<ClinicianOption[]>([]);
  const [selectedClinicianToAssign, setSelectedClinicianToAssign] = useState<string>('');
  const [assigningClinician, setAssigningClinician] = useState<boolean>(false);
  const [assignSuccess, setAssignSuccess] = useState<string | null>(null);

  const [isMessageModalOpen, setMessageModalOpen] = useState(false);
  const [isAppointmentModalOpen, setAppointmentModalOpen] = useState(false);
  const [isLaunchModalOpen, setLaunchModalOpen] = useState(false);
  const [isSubscribeModalOpen, setSubscribeModalOpen] = useState(false);
  const [reminderDismissed, setReminderDismissed] = useState(false);

  useEffect(() => {
    fetchAvailableClinicians().then((list) => {
      setAvailableClinicians(list);
      if (list.length > 0) {
        setSelectedClinicianToAssign(list[0].id);
      }
    });
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      setLoading(true);
      const data = await fetchPatientDashboardStats(effectivePatientId);
      if (isMounted) {
        setDashboardStats(data);
        setLoading(false);
      }
    }

    loadData();

    const isRecorded = searchParams.get('session_recorded');
    if (isRecorded) {
      const summary = getLastSessionSummary();
      if (summary) {
        setLastSummary(summary);
      }
    }

    const handleFocus = () => {
      fetchPatientDashboardStats(effectivePatientId).then((data) => {
        if (isMounted) {
          setDashboardStats(data);
        }
      });
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      isMounted = false;
      window.removeEventListener('focus', handleFocus);
    };
  }, [effectivePatientId, searchParams]);

  const handleAssignClinician = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClinicianToAssign) return;

    setAssigningClinician(true);
    const res = await assignClinicianToPatient(effectivePatientId, selectedClinicianToAssign);

    if (res.success) {
      setAssignSuccess('Doctor successfully assigned! Refreshing telemetry...');
      const freshData = await fetchPatientDashboardStats(effectivePatientId);
      setDashboardStats(freshData);
      setTimeout(() => setAssignSuccess(null), 3000);
    } else {
      alert('Error assigning clinician: ' + res.error);
    }
    setAssigningClinician(false);
  };

  const prescription = dashboardStats?.prescription || {
    id: 'rx-default',
    patient_id: effectivePatientId,
    clinician_id: 'c-001',
    exercise_type: 'knee_extension',
    target_angle: 110,
    sets: 3,
    reps: 10,
    frequency_per_week: 5,
    notes: 'Focus on smooth controlled movement.',
    created_at: new Date().toISOString(),
  };

  const assignedClinician = dashboardStats?.assignedClinician || {
    id: 'c-001',
    name: 'Dr. Sarah Chen, PT, DPT',
    credentials: 'Board Certified Neurologic Specialist (NCS)',
    specialty: 'Post-Stroke Motor Neuro-Rehabilitation',
  };

  const isClinicianAssigned = dashboardStats?.isClinicianAssigned ?? true;
  const patientDisplayName = profile?.full_name || 'Patient';
  const condition = dashboardStats?.condition || 'Post-Stroke Motor Rehabilitation';
  const exerciseNameFormatted = prescription.exercise_type === 'knee_extension' 
    ? 'Seated Knee Extension' 
    : 'Active Shoulder Raise';

  const completionRate = dashboardStats?.completionRate || 0;
  const totalRepsCompleted = dashboardStats?.totalRepsCompleted || 0;
  const totalRepsPrescribed = dashboardStats?.totalRepsPrescribed || (prescription.sets * prescription.reps * (prescription.frequency_per_week || 5));
  const romHistory = dashboardStats?.romHistory || [];
  const totalSessions = dashboardStats?.totalSessions || 0;

  const reminderInfo = useMemo(() => {
    const freq = prescription.frequency_per_week || 5;
    const expectedIntervalDays = Math.max(1, Math.round(7 / freq));
    const hasSessionToday = lastSummary !== null || (dashboardStats?.sessionsHistory[0]?.date.includes('Today') && !reminderDismissed);
    const isNew = totalSessions === 0;
    const isOverdue = !hasSessionToday;

    return {
      isNew,
      isOverdue,
      expectedIntervalDays,
      prescribedFrequency: freq,
    };
  }, [prescription, lastSummary, dashboardStats?.sessionsHistory, reminderDismissed, totalSessions]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      
      {/* 0. Prompt for Unassigned Clinician */}
      {!isClinicianAssigned && (
        <section 
          className="bg-gradient-to-r from-amber-500 to-amber-600 text-white rounded-3xl p-6 sm:p-8 shadow-xl border-2 border-amber-400 flex flex-col lg:flex-row lg:items-center justify-between gap-6 animate-in slide-in-from-top-4"
          role="alert"
        >
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center shrink-0 border border-white/30 text-white">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-900/60 text-amber-200 text-xs font-black uppercase tracking-wider mb-1">
                Doctor Not Linked
              </div>
              <h2 className="text-xl sm:text-2xl font-black">
                Assign Your Physical Therapist to Link Your Care
              </h2>
              <p className="text-xs sm:text-sm text-amber-100 font-medium max-w-2xl mt-1">
                Your account is currently not assigned to a doctor. Link your clinician below so your telemetry synchronizes to their caseload and 1-to-1 secure chat is enabled.
              </p>
              {assignSuccess && (
                <p className="text-xs font-bold text-emerald-100 bg-emerald-800/80 px-3 py-1 rounded-xl mt-2 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-300" /> {assignSuccess}
                </p>
              )}
            </div>
          </div>

          <form onSubmit={handleAssignClinician} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <select
              value={selectedClinicianToAssign}
              onChange={(e) => setSelectedClinicianToAssign(e.target.value)}
              className="px-4 py-3 bg-white text-slate-900 text-sm font-bold rounded-2xl border-2 border-amber-300 focus:outline-none focus:ring-2 focus:ring-white cursor-pointer"
            >
              {availableClinicians.length === 0 ? (
                <option value="c-001">Dr. Sarah Chen, PT, DPT</option>
              ) : (
                availableClinicians.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.specialty})
                  </option>
                ))
              )}
            </select>
            <button
              type="submit"
              disabled={assigningClinician}
              className="px-6 py-3 rounded-2xl bg-slate-950 hover:bg-slate-900 text-white font-black text-sm transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {assigningClinician ? (
                <Activity className="w-4 h-4 animate-spin text-amber-400" />
              ) : (
                <UserCheck className="w-4 h-4 text-amber-400" />
              )}
              <span>Assign Doctor</span>
            </button>
          </form>
        </section>
      )}

      {/* Success Notification Banner for newly completed workout */}
      {lastSummary && (
        <section 
          className="bg-emerald-600 text-white rounded-3xl p-5 sm:p-6 shadow-xl border-2 border-emerald-400 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in slide-in-from-top-4 duration-300"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/20 text-white flex items-center justify-center shrink-0 border border-white/30">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wide bg-emerald-800/80 px-2.5 py-0.5 rounded-full border border-emerald-400/40">
                  Telemetry Synced to Database
                </span>
                <span className="text-xs text-emerald-100 font-bold">
                  {lastSummary.durationMinutes}m Session
                </span>
              </div>
              <h2 className="text-xl font-black mt-1">
                Workout Successfully Logged!
              </h2>
              <p className="text-xs sm:text-sm text-emerald-100 font-semibold mt-0.5">
                Completed <strong>{lastSummary.totalReps} Reps</strong> ({lastSummary.targetMetCount} met clinical target) with an average peak angle of <strong>{lastSummary.avgPeakAngle}°</strong>. Your doctor can now review your kinematics.
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              setLastSummary(null);
              clearLastSessionSummary();
            }}
            type="button"
            className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors self-end sm:self-center cursor-pointer"
            title="Dismiss notification"
            aria-label="Dismiss notification"
          >
            <X className="w-5 h-5" />
          </button>
        </section>
      )}

      {/* 1. Header Banner */}
      <section className="bg-gradient-to-r from-teal-800 via-teal-900 to-slate-900 rounded-3xl p-6 sm:p-10 text-white shadow-xl border-2 border-teal-700/50 relative overflow-hidden">
        <div className="absolute -right-12 -bottom-12 w-80 h-80 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-teal-500/20 text-teal-200 text-xs sm:text-sm font-bold backdrop-blur-sm border border-teal-400/30">
              <Sparkles className="w-4 h-4 text-teal-300" /> NeuroFlex Patient Portal
            </div>
            
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white">
              Hello, {patientDisplayName}
            </h1>
            
            <div className="flex flex-wrap items-center gap-y-2 gap-x-4 text-teal-100 text-sm sm:text-base font-medium">
              <span className="flex items-center gap-1.5 bg-teal-950/60 px-3 py-1 rounded-xl border border-teal-700/50">
                <Stethoscope className="w-4 h-4 text-teal-300" />
                Assigned Clinician: <strong className="text-white font-bold">{assignedClinician.name}</strong>
              </span>
              <span className="flex items-center gap-1.5 text-teal-200 text-xs sm:text-sm">
                <ShieldCheck className="w-4 h-4 text-emerald-400" /> {condition}
              </span>
            </div>
          </div>

          <div className="shrink-0">
            <button
              onClick={() => setLaunchModalOpen(true)}
              type="button"
              className="w-full sm:w-auto min-h-[64px] px-8 py-4 rounded-2xl bg-teal-400 hover:bg-teal-300 active:bg-teal-500 text-slate-950 text-xl font-black shadow-lg shadow-teal-500/25 transition-all flex items-center justify-center gap-3 focus:ring-4 focus:ring-teal-200 active:scale-[0.98] cursor-pointer"
              aria-label="Start Exercise Session"
            >
              <Play className="w-6 h-6 fill-slate-950 stroke-slate-950" />
              <span>Start Exercise Session</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. Automated Session Reminder Banner */}
      {reminderInfo.isOverdue && !reminderDismissed && (
        <section 
          className="bg-amber-50 border-2 border-amber-300 rounded-3xl p-5 sm:p-6 text-amber-950 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in"
          role="alert"
          aria-live="polite"
        >
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-200/80 text-amber-900 flex items-center justify-center shrink-0 border border-amber-300">
              <Bell className="w-6 h-6 animate-bounce" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wide bg-amber-200 text-amber-900 px-2 py-0.5 rounded">
                  {reminderInfo.isNew ? 'First Session Ready' : 'Therapy Due Reminder'}
                </span>
                <span className="text-xs font-bold text-amber-800">
                  Target: {prescription.frequency_per_week} sessions/week
                </span>
              </div>
              <h2 className="text-lg font-black text-amber-950 mt-1">
                {reminderInfo.isNew 
                  ? 'Welcome! You have not completed your first rehabilitation session yet.' 
                  : 'You have not completed a rehab session today.'}
              </h2>
              <p className="text-xs sm:text-sm text-amber-900 font-medium mt-0.5">
                Complete your prescribed {exerciseNameFormatted} routine to begin recording your kinematics and range of motion.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => navigate(`/patient/exercise-session?exercise=${prescription.exercise_type}`)}
              type="button"
              className="touch-target px-5 py-2.5 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white font-black text-sm transition-all shadow-sm flex items-center gap-2 cursor-pointer"
            >
              <span>Start Session Now</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setReminderDismissed(true)}
              type="button"
              className="p-2 rounded-xl text-amber-700 hover:bg-amber-100 touch-target transition-colors cursor-pointer"
              title="Dismiss reminder"
              aria-label="Dismiss reminder"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </section>
      )}

      {/* 3. Top Stats & Today's Prescription Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        <section className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-slate-200 shadow-md flex flex-col justify-between" aria-label="Repetition Completion Rate">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-slate-500 uppercase tracking-wider">
                Weekly Adherence
              </span>
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center border border-teal-200">
                <Award className="w-5 h-5" />
              </div>
            </div>

            <div className="flex items-baseline gap-3">
              <span className="text-5xl font-black text-slate-900">{completionRate}%</span>
              <span className={`text-xs sm:text-sm font-bold px-2.5 py-1 rounded-full border flex items-center gap-1 ${
                completionRate > 0 
                  ? 'text-emerald-700 bg-emerald-50 border-emerald-200' 
                  : 'text-slate-600 bg-slate-100 border-slate-200'
              }`}>
                <TrendingUp className="w-3.5 h-3.5" /> 
                {completionRate > 0 ? 'Live Synced' : 'No Sessions Yet'}
              </span>
            </div>

            <p className="text-slate-600 text-base font-semibold mt-3">
              {completionRate}% of prescribed reps completed this week
            </p>
          </div>

          <div className="mt-6 space-y-2">
            <div className="flex justify-between text-xs font-bold text-slate-500">
              <span>{totalRepsCompleted} reps completed</span>
              <span>Goal: {totalRepsPrescribed} reps</span>
            </div>
            <div className="w-full bg-slate-100 h-4 rounded-full overflow-hidden p-0.5 border border-slate-200">
              <div 
                className="bg-teal-600 h-full rounded-full transition-all duration-500" 
                style={{ width: `${Math.min(100, completionRate)}%` }}
              />
            </div>
          </div>
        </section>

        <section className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-sky-200 shadow-md lg:col-span-2 flex flex-col justify-between" aria-label="Today's Prescription">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center border border-sky-200">
                  <Target className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-bold text-sky-700 uppercase tracking-wider block">Prescribed Regimen</span>
                  <h2 className="text-2xl font-black text-slate-900 leading-tight">Today's Prescription</h2>
                </div>
              </div>
              <span className="bg-sky-100 text-sky-900 text-xs sm:text-sm font-bold px-3 py-1 rounded-full border border-sky-300">
                {prescription.frequency_per_week}x Per Week
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-4">
              <div className="bg-sky-50/60 p-3.5 rounded-2xl border border-sky-100">
                <div className="text-xs font-bold text-slate-500">Exercise</div>
                <div className="text-base font-black text-slate-900 mt-0.5">{exerciseNameFormatted}</div>
              </div>

              <div className="bg-sky-50/60 p-3.5 rounded-2xl border border-sky-100">
                <div className="text-xs font-bold text-slate-500">Target Angle</div>
                <div className="text-base font-black text-teal-700 mt-0.5">{prescription.target_angle}°</div>
              </div>

              <div className="bg-sky-50/60 p-3.5 rounded-2xl border border-sky-100">
                <div className="text-xs font-bold text-slate-500">Sets</div>
                <div className="text-base font-black text-slate-900 mt-0.5">{prescription.sets} Sets</div>
              </div>

              <div className="bg-sky-50/60 p-3.5 rounded-2xl border border-sky-100">
                <div className="text-xs font-bold text-slate-500">Reps per Set</div>
                <div className="text-base font-black text-slate-900 mt-0.5">{prescription.reps} Reps</div>
              </div>
            </div>

            {prescription.notes && (
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-sm text-slate-700 flex items-start gap-2.5">
                <Info className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-900 font-bold">Clinical Note:</strong> {prescription.notes}
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Prescribed by {assignedClinician.name}</span>
            <span className="font-semibold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Ready for session
            </span>
          </div>
        </section>

      </div>

      {/* 4. Range of Motion (ROM) Trend Chart */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-slate-200 shadow-md space-y-4" aria-label="Range of Motion Trend">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-teal-600" />
              <h2 className="text-2xl font-black text-slate-900">Range of Motion (ROM) Trend</h2>
            </div>
            <p className="text-slate-500 text-sm font-medium">
              {romHistory.length > 0
                ? `Peak extension angle achieved across recorded rehabilitation sessions (${romHistory.length} Sessions)`
                : 'No rehabilitation sessions recorded yet for this patient.'}
            </p>
          </div>
          {romHistory.length > 0 && (
            <div className="flex items-center gap-4 text-xs font-bold">
              <span className="flex items-center gap-1.5 text-slate-700">
                <span className="w-3.5 h-3.5 rounded-full bg-teal-600 inline-block" /> Measured Angle (°)
              </span>
              <span className="flex items-center gap-1.5 text-amber-700">
                <span className="w-3.5 h-1 bg-amber-500 inline-block" /> Prescribed Target ({prescription.target_angle}°)
              </span>
            </div>
          )}
        </div>

        {romHistory.length === 0 ? (
          <div className="h-64 sm:h-72 w-full flex flex-col items-center justify-center p-6 text-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-300 space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-teal-100 text-teal-700 flex items-center justify-center border border-teal-200">
              <Activity className="w-7 h-7" />
            </div>
            <div className="max-w-md space-y-1">
              <h3 className="text-lg font-black text-slate-900">No Sessions Recorded Yet</h3>
              <p className="text-xs sm:text-sm text-slate-600 font-medium">
                Your joint angle telemetry and Range of Motion chart will automatically plot here as you complete workouts.
              </p>
            </div>
            <button
              onClick={() => setLaunchModalOpen(true)}
              type="button"
              className="touch-target px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-black shadow transition-all flex items-center gap-2 cursor-pointer mt-2"
            >
              <Play className="w-4 h-4 fill-white" /> Start First Session
            </button>
          </div>
        ) : (
          <div className="h-72 sm:h-80 w-full pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={romHistory} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis 
                  dataKey="date" 
                  stroke="#64748b" 
                  fontSize={13} 
                  fontWeight={600} 
                  tickLine={false} 
                />
                <YAxis 
                  domain={[60, 180]} 
                  stroke="#64748b" 
                  fontSize={13} 
                  fontWeight={600} 
                  tickFormatter={(val) => `${val}°`} 
                />
                <Tooltip 
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl text-xs space-y-1 border border-slate-700">
                          <p className="font-bold text-teal-300">{data.date} ({data.session})</p>
                          <p className="text-sm font-black">Measured: {data.romAngle}°</p>
                          <p className="text-slate-300">Target Goal: {data.targetAngle}°</p>
                          <p className={`font-bold ${data.targetMet ? 'text-emerald-400' : 'text-amber-400'}`}>
                            {data.targetMet ? '✓ Target Met' : 'Approaching Target'}
                          </p>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <ReferenceLine 
                  y={prescription.target_angle} 
                  stroke="#f59e0b" 
                  strokeDasharray="5 5" 
                  strokeWidth={2} 
                  label={{ value: `Goal: ${prescription.target_angle}°`, fill: '#b45309', fontSize: 12, position: 'top' }} 
                />
                <Line 
                  type="monotone" 
                  dataKey="romAngle" 
                  stroke="#0d9488" 
                  strokeWidth={4} 
                  dot={{ r: 6, fill: '#0d9488', stroke: '#ffffff', strokeWidth: 2 }} 
                  activeDot={{ r: 9, fill: '#0f766e', stroke: '#ffffff', strokeWidth: 3 }} 
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="bg-teal-50/70 p-4 rounded-2xl border border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-teal-900 font-semibold">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-500 shrink-0" />
            <span>
              {romHistory.length > 0 ? (
                <><strong>Live Progress:</strong> Peak ROM is tracking at <strong>{romHistory[romHistory.length - 1]?.romAngle}°</strong> with continuous telemetry sync.</>
              ) : (
                <><strong>Getting Started:</strong> Complete your first session to record your initial kinematics baseline.</>
              )}
            </span>
          </div>
          <span className="text-teal-700 font-bold flex items-center gap-1">
            <Zap className="w-4 h-4 text-amber-500" /> Real-time Telemetry
          </span>
        </div>
      </section>

      {/* 5. Practitioner Connect Section */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-slate-200 shadow-md" aria-label="Practitioner Connect">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-2xl border-2 border-emerald-300 shrink-0">
              {assignedClinician.name.split(' ').map(n => n[0]).filter(Boolean).slice(0, 2).join('') || 'DR'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-2xl font-black text-slate-900">{assignedClinician.name}</h3>
                <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-full border border-emerald-300">
                  Assigned PT
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-600 mt-0.5">
                {assignedClinician.credentials}
              </p>
              <p className="text-xs text-slate-500 font-medium">
                Specialty: {assignedClinician.specialty}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => setMessageModalOpen(true)}
              type="button"
              className="touch-target px-5 py-3.5 rounded-2xl border-2 border-teal-600 bg-teal-50/70 hover:bg-teal-100 text-teal-900 text-base font-extrabold flex items-center justify-center gap-2 transition-colors focus:ring-4 focus:ring-teal-200 cursor-pointer"
              aria-label="Message your clinician"
            >
              <MessageSquare className="w-5 h-5 text-teal-700" />
              <span>Message</span>
            </button>

            <button
              onClick={() => setAppointmentModalOpen(true)}
              type="button"
              className="touch-target px-6 py-3.5 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-base font-extrabold shadow-md hover:shadow transition-all flex items-center justify-center gap-2 focus:ring-4 focus:ring-teal-300 cursor-pointer"
              aria-label="Book an appointment"
            >
              <Calendar className="w-5 h-5" />
              <span>Book Appointment</span>
            </button>
            
            <button
              onClick={() => setSubscribeModalOpen(true)}
              type="button"
              className="touch-target px-6 py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 text-white text-base font-extrabold shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 focus:ring-4 focus:ring-indigo-300 cursor-pointer"
              aria-label="Subscribe to Continue Care"
            >
              <ShieldCheck className="w-5 h-5" />
              <span>Subscribe to Care</span>
            </button>
          </div>

        </div>
      </section>

      {/* Interactive Modals */}
      <MessageModal
        isOpen={isMessageModalOpen}
        onClose={() => setMessageModalOpen(false)}
        currentUserId={effectivePatientId}
        recipientId={assignedClinician.id || 'c-001'}
        recipientName={assignedClinician.name}
        recipientRole="Physical Therapist"
      />

      <AppointmentModal
        isOpen={isAppointmentModalOpen}
        onClose={() => setAppointmentModalOpen(false)}
        patientId={effectivePatientId}
        clinicianId={assignedClinician.id || 'c-001'}
        clinicianName={assignedClinician.name}
      />

      <ExerciseLaunchModal
        isOpen={isLaunchModalOpen}
        onClose={() => setLaunchModalOpen(false)}
        prescription={prescription}
      />

      {/* Embedded 4-Gateway Subscription Modal */}
      <SubscribeToCareModal
        isOpen={isSubscribeModalOpen}
        onClose={() => setSubscribeModalOpen(false)}
        monthlyFeeInr={3999}
        doctorName={assignedClinician.name}
        doctorUpiId="neuroflex.care@upi"
        onSuccess={(planName, txId) => {
          alert(`🎉 Successfully subscribed to ${planName}! Reference: ${txId}`);
          setSubscribeModalOpen(false);
        }}
      />

    </main>
  );
};

export default PatientDashboard;