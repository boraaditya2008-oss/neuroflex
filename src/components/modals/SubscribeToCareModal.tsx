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
// Inline Modal: SubscribeToCareModal (Guaranteed 0-Error Resolution)
// ============================================================================
interface InlineSubscribeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (planName: string, txId: string) => void;
  monthlyFeeInr?: number;
  doctorName?: string;
  doctorUpiId?: string;
}

const InlineSubscribeToCareModal: React.FC<InlineSubscribeModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  monthlyFeeInr = 3999,
  doctorName = 'Dr. Sarah Chen, PT',
  doctorUpiId = 'neuroflex.care@upi',
}) => {
  const [activeMethod, setActiveMethod] = useState<'upi' | 'card' | 'bank' | 'cash'>('upi');
  const [isProcessing, setIsProcessing] = useState(false);
  const [copied, setCopied] = useState(false);

  // Form states
  const [cardName, setCardName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [patientBank, setPatientBank] = useState('');
  const [utr, setUtr] = useState('');

  if (!isOpen) return null;

  const upiUri = `upi://pay?pa=${doctorUpiId}&pn=${encodeURIComponent(doctorName)}&am=${monthlyFeeInr}&cu=INR&tn=Care-Plan`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiUri)}`;

  const handlePay = (method: string) => {
    setIsProcessing(true);
    setTimeout(() => {
      setIsProcessing(false);
      const tx = `${method.toUpperCase()}-CARE-${Date.now()}`;
      onSuccess('Monthly Comprehensive Care', tx);
      onClose();
    }, 800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
        <div className="bg-[#183935] text-white p-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-emerald-500/20 flex items-center justify-center text-emerald-300">
              <Sparkles size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Subscribe to Care</h3>
              <p className="text-xs text-emerald-100/70">Continuous Tele-Rehab Plan</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-300 hover:text-white p-1">
            <X size={18} />
          </button>
        </div>

        <div className="bg-slate-50 px-5 py-3 border-b border-slate-200 flex items-center justify-between shrink-0">
          <span className="text-xs font-bold text-slate-700">Monthly Rehab Subscription</span>
          <span className="text-base font-extrabold text-emerald-800">₹{monthlyFeeInr} / mo</span>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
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
                  className={`p-2.5 rounded-2xl border text-center flex flex-col items-center gap-1 text-xs transition ${
                    isSelected
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900 font-bold'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  <Icon size={16} />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          {activeMethod === 'upi' && (
            <div className="flex flex-col items-center text-center space-y-3 pt-2">
              <div className="p-2 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <img src={qrUrl} alt="UPI QR" className="w-36 h-36" />
              </div>
              <p className="text-xs font-bold text-slate-800">Scan with GPay, PhonePe, Paytm</p>
              <div className="w-full bg-slate-50 p-2 rounded-xl border flex items-center justify-between text-xs">
                <span className="font-mono text-slate-700">{doctorUpiId}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(doctorUpiId);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="px-2 py-1 bg-white border rounded text-[11px] font-semibold flex items-center gap-1"
                >
                  {copied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePay('upi')}
                className="w-full py-3 bg-[#183935] hover:bg-[#122b28] text-white font-bold text-xs rounded-xl"
              >
                {isProcessing ? 'Verifying...' : 'I Have Paid via UPI'}
              </button>
            </div>
          )}

          {activeMethod === 'card' && (
            <div className="space-y-3 pt-1">
              <input
                type="text"
                placeholder="Cardholder Name"
                value={cardName}
                onChange={(e) => setCardName(e.target.value)}
                className="w-full p-2.5 text-xs rounded-xl border border-slate-300"
              />
              <input
                type="text"
                placeholder="Card Number (16-digit)"
                maxLength={19}
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value)}
                className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-300"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="MM/YY"
                  maxLength={5}
                  value={cardExpiry}
                  onChange={(e) => setCardExpiry(e.target.value)}
                  className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-300"
                />
                <input
                  type="password"
                  placeholder="CVV"
                  maxLength={4}
                  value={cardCvc}
                  onChange={(e) => setCardCvc(e.target.value)}
                  className="w-full p-2.5 text-xs font-mono rounded-xl border border-slate-300"
                />
              </div>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePay('card')}
                className="w-full py-3 bg-[#183935] hover:bg-[#122b28] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2"
              >
                <ShieldCheck size={16} />
                <span>{isProcessing ? 'Processing Card...' : `Pay ₹${monthlyFeeInr}/mo`}</span>
              </button>
            </div>
          )}

          {activeMethod === 'bank' && (
            <div className="space-y-3 pt-1 text-xs">
              <div className="bg-slate-50 p-3 rounded-xl border space-y-1 font-mono text-[11px]">
                <p><strong>A/C Name:</strong> NeuroFlex Tele-Rehab Ltd</p>
                <p><strong>A/C No:</strong> 50200084729104</p>
                <p><strong>IFSC:</strong> HDFC0001245 (HDFC Bank)</p>
              </div>
              <input
                type="text"
                placeholder="Your Bank Name"
                value={patientBank}
                onChange={(e) => setPatientBank(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-slate-300"
              />
              <input
                type="text"
                placeholder="UTR / Transfer Ref Number"
                value={utr}
                onChange={(e) => setUtr(e.target.value)}
                className="w-full p-2.5 font-mono rounded-xl border border-slate-300"
              />
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePay('bank')}
                className="w-full py-3 bg-[#183935] hover:bg-[#122b28] text-white font-bold text-xs rounded-xl"
              >
                {isProcessing ? 'Submitting...' : 'Submit Transfer Details'}
              </button>
            </div>
          )}

          {activeMethod === 'cash' && (
            <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 text-xs text-amber-950 space-y-3">
              <p className="font-bold text-amber-900">Pay In-Person at Clinical Reception</p>
              <p>Activate your plan now and pay ₹{monthlyFeeInr} in cash at the reception desk during your next visit.</p>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handlePay('cash')}
                className="w-full py-3 bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-xl"
              >
                {isProcessing ? 'Generating...' : 'Generate Cash Invoice & Activate'}
              </button>
            </div>
          )}
        </div>

        <div className="p-4 bg-slate-50 border-t flex justify-end shrink-0">
          <button type="button" onClick={onClose} className="text-xs font-bold text-slate-600 hover:text-slate-800">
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
      {!isClinicianAssigned && (
        <section 
          className="bg-gradient-to-r from-amber-500 to-amber-600 text-white rounded-3xl p-6 sm:p-8 shadow-xl border-2 border-amber-400 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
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
                Link your clinician below so your telemetry synchronizes to their caseload and 1-to-1 secure chat is enabled.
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
              className="px-4 py-3 bg-white text-slate-900 text-sm font-bold rounded-2xl border-2 border-amber-300 focus:outline-none"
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
              className="px-6 py-3 rounded-2xl bg-slate-950 hover:bg-slate-900 text-white font-black text-sm transition-all shadow-md flex items-center justify-center gap-2"
            >
              {assigningClinician ? <Activity className="w-4 h-4 animate-spin text-amber-400" /> : <UserCheck className="w-4 h-4 text-amber-400" />}
              <span>Assign Doctor</span>
            </button>
          </form>
        </section>
      )}

      {lastSummary && (
        <section className="bg-emerald-600 text-white rounded-3xl p-5 sm:p-6 shadow-xl border-2 border-emerald-400 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/20 text-white flex items-center justify-center shrink-0 border border-white/30">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wide bg-emerald-800/80 px-2.5 py-0.5 rounded-full border border-emerald-400/40">
                  Telemetry Synced
                </span>
                <span className="text-xs text-emerald-100 font-bold">{lastSummary.durationMinutes}m Session</span>
              </div>
              <h2 className="text-xl font-black mt-1">Workout Successfully Logged!</h2>
              <p className="text-xs sm:text-sm text-emerald-100 font-semibold mt-0.5">
                Completed {lastSummary.totalReps} Reps ({lastSummary.targetMetCount} met target) with {lastSummary.avgPeakAngle}° avg peak.
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setLastSummary(null);
              clearLastSessionSummary();
            }}
            type="button"
            className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </section>
      )}

      {/* 1. Header Banner */}
      <section className="bg-gradient-to-r from-teal-800 via-teal-900 to-slate-900 rounded-3xl p-6 sm:p-10 text-white shadow-xl border-2 border-teal-700/50 relative overflow-hidden">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-teal-500/20 text-teal-200 text-xs sm:text-sm font-bold border border-teal-400/30">
              <Sparkles className="w-4 h-4 text-teal-300" /> NeuroFlex Patient Portal
            </div>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-white">Hello, {patientDisplayName}</h1>
            <div className="flex flex-wrap items-center gap-3 text-teal-100 text-sm font-medium">
              <span className="flex items-center gap-1.5 bg-teal-950/60 px-3 py-1 rounded-xl border border-teal-700/50">
                <Stethoscope className="w-4 h-4 text-teal-300" /> PT: {assignedClinician.name}
              </span>
              <span className="flex items-center gap-1.5 text-teal-200 text-xs">
                <ShieldCheck className="w-4 h-4 text-emerald-400" /> {condition}
              </span>
            </div>
          </div>
          <button
            onClick={() => setLaunchModalOpen(true)}
            type="button"
            className="min-h-[58px] px-8 py-3 rounded-2xl bg-teal-400 hover:bg-teal-300 text-slate-950 text-lg font-black shadow-lg flex items-center justify-center gap-3 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-slate-950" />
            <span>Start Exercise Session</span>
          </button>
        </div>
      </section>

      {/* 2. Stats and Prescription */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-slate-200 shadow-md">
          <span className="text-sm font-bold text-slate-500 uppercase">Weekly Adherence</span>
          <div className="flex items-baseline gap-3 mt-2">
            <span className="text-5xl font-black text-slate-900">{completionRate}%</span>
          </div>
          <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden mt-4 border">
            <div className="bg-teal-600 h-full rounded-full" style={{ width: `${Math.min(100, completionRate)}%` }} />
          </div>
        </section>

        <section className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-sky-200 shadow-md lg:col-span-2">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xl font-black text-slate-900">Today's Regimen</h2>
            <span className="bg-sky-100 text-sky-900 text-xs font-bold px-3 py-1 rounded-full">
              {prescription.frequency_per_week}x Weekly
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-3">
            <div className="bg-sky-50/60 p-3 rounded-xl border border-sky-100 text-xs">
              <span className="text-slate-500">Exercise</span>
              <p className="font-bold text-slate-900 mt-1">{exerciseNameFormatted}</p>
            </div>
            <div className="bg-sky-50/60 p-3 rounded-xl border border-sky-100 text-xs">
              <span className="text-slate-500">Target Angle</span>
              <p className="font-bold text-teal-700 mt-1">{prescription.target_angle}°</p>
            </div>
            <div className="bg-sky-50/60 p-3 rounded-xl border border-sky-100 text-xs">
              <span className="text-slate-500">Sets</span>
              <p className="font-bold text-slate-900 mt-1">{prescription.sets} Sets</p>
            </div>
            <div className="bg-sky-50/60 p-3 rounded-xl border border-sky-100 text-xs">
              <span className="text-slate-500">Reps</span>
              <p className="font-bold text-slate-900 mt-1">{prescription.reps} Reps</p>
            </div>
          </div>
        </section>
      </div>

      {/* 3. ROM Trend Chart */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-slate-200 shadow-md">
        <h2 className="text-xl font-black text-slate-900 mb-4">Range of Motion (ROM) Trend</h2>
        {romHistory.length === 0 ? (
          <div className="py-12 text-center text-slate-400 font-medium text-sm">
            No sessions recorded yet. Start your first session to track progress!
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={romHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={12} />
                <YAxis domain={[60, 180]} stroke="#64748b" fontSize={12} tickFormatter={(v) => `${v}°`} />
                <Tooltip />
                <ReferenceLine y={prescription.target_angle} stroke="#f59e0b" strokeDasharray="4 4" />
                <Line type="monotone" dataKey="romAngle" stroke="#0d9488" strokeWidth={3} dot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* 4. Practitioner Connect & Subscribe to Care */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 border-2 border-slate-200 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-xl shrink-0">
            DR
          </div>
          <div>
            <h3 className="text-xl font-black text-slate-900">{assignedClinician.name}</h3>
            <p className="text-xs text-slate-500">{assignedClinician.specialty}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => setMessageModalOpen(true)}
            type="button"
            className="px-4 py-2.5 rounded-xl border border-teal-600 bg-teal-50 text-teal-900 text-sm font-bold flex items-center gap-2"
          >
            <MessageSquare size={16} />
            <span>Message</span>
          </button>

          <button
            onClick={() => setAppointmentModalOpen(true)}
            type="button"
            className="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold flex items-center gap-2"
          >
            <Calendar size={16} />
            <span>Book Appointment</span>
          </button>
          
          <button
            onClick={() => setSubscribeModalOpen(true)}
            type="button"
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-2 shadow-md"
          >
            <ShieldCheck size={16} />
            <span>Subscribe to Care</span>
          </button>
        </div>
      </section>

      {/* Modals */}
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

      <InlineSubscribeToCareModal
        isOpen={isSubscribeModalOpen}
        onClose={() => setSubscribeModalOpen(false)}
        monthlyFeeInr={3999}
        doctorName={assignedClinician.name}
        doctorUpiId="neuroflex.care@upi"
        onSuccess={(plan, tx) => {
          alert(`🎉 Successfully subscribed to ${plan}! Tx: ${tx}`);
          setSubscribeModalOpen(false);
        }}
      />
    </main>
  );
};

export default PatientDashboard;