import { supabase, isSupabaseConfigured } from './supabase';
import { getMockPatients } from './mockData';
import type { MockPatientDetail } from './mockData';
import type { ExerciseType } from '../types';
import { getStartOfCurrentWeek, isValidUuid, getStoredDemoSessions } from './sessionService';
import { getStoredDemoAccounts } from '../context/AuthContext';

export interface ClinicianOption {
  id: string;
  name: string;
  credentials: string;
  specialty: string;
  email?: string;
}

export const defaultClinicianOptions: ClinicianOption[] = [
  {
    id: 'c-001',
    name: 'Dr. Sarah Chen, PT, DPT',
    credentials: 'Board Certified Neurologic Specialist (NCS)',
    specialty: 'Post-Stroke Motor Neuro-Rehabilitation',
    email: 'dr.sarah.clinician@example.com',
  },
];

/**
 * Fetch all registered clinicians from Supabase profiles / clinician_profiles.
 */
export async function fetchAvailableClinicians(): Promise<ClinicianOption[]> {
  if (isSupabaseConfigured) {
    try {
      console.log('⚡ [ClinicianService] Fetching available clinicians...');

      const { data, error } = await supabase
        .from('profiles')
        .select(`
          id,
          full_name,
          email,
          role,
          clinician_profiles (
            credentials,
            specialty
          )
        `)
        .eq('role', 'clinician');

      console.log('⚡ [ClinicianService] Available clinicians result:', { count: data?.length || 0, error });

      if (!error && data && data.length > 0) {
        return data.map((c: any) => {
          const cp = Array.isArray(c.clinician_profiles) ? c.clinician_profiles[0] : c.clinician_profiles;
          return {
            id: c.id,
            name: c.full_name || 'Dr. ' + (c.email ? c.email.split('@')[0] : 'Clinician'),
            credentials: cp?.credentials || 'Licensed Physical Therapist',
            specialty: cp?.specialty || 'Neurologic Physical Therapy',
            email: c.email,
          };
        });
      }
    } catch (err) {
      console.error('❌ [ClinicianService] Exception fetching clinicians:', err);
    }
  }

  return defaultClinicianOptions;
}

/**
 * Assign or update a patient's clinician in patient_profiles and initialize default prescription.
 */
export async function assignClinicianToPatient(
  patientId: string,
  clinicianId: string
): Promise<{ success: boolean; error?: string }> {
  console.log(`⚡ [ClinicianService] Assigning patient ${patientId} to clinician ${clinicianId}...`);

  if (isSupabaseConfigured) {
    try {
      // 1. Upsert patient_profiles
      const { data, error } = await supabase
        .from('patient_profiles')
        .upsert({
          user_id: patientId,
          assigned_clinician_id: clinicianId,
          condition: 'Post-Stroke Motor Rehabilitation',
        })
        .select();

      console.log('⚡ [ClinicianService] patient_profiles update response:', { data, error });

      if (error) {
        console.error('❌ [ClinicianService] Failed to assign clinician:', error);
        return { success: false, error: error.message };
      }

      // 2. Ensure a default prescription exists if patient has none yet
      const { data: existingRx } = await supabase
        .from('prescriptions')
        .select('id')
        .eq('patient_id', patientId)
        .limit(1);

      if (!existingRx || existingRx.length === 0) {
        console.log(`⚡ [ClinicianService] Creating default prescription for patient ${patientId}...`);
        await supabase
          .from('prescriptions')
          .insert([
            {
              patient_id: patientId,
              clinician_id: clinicianId,
              exercise_type: 'knee_extension',
              target_angle: 110,
              sets: 3,
              reps: 10,
              frequency_per_week: 5,
              notes: 'Focus on full terminal extension with a 2-second isometric pause. Keep back upright against chair.',
            },
          ]);
      }

      return { success: true };
    } catch (err: any) {
      console.error('❌ [ClinicianService] Exception assigning clinician:', err);
      return { success: false, error: err.message || 'Failed to link clinician' };
    }
  }

  return { success: true };
}

/**
 * Fetch clinician's real caseload from Supabase:
 * SELECT * FROM patient_profiles WHERE assigned_clinician_id = auth.uid()
 * with joined profile, sessions, and session_reps.
 */
export async function fetchClinicianCaseload(clinicianId: string): Promise<MockPatientDetail[]> {
  console.log(`⚡ [ClinicianCaseload] Querying caseload for clinician_id: ${clinicianId}`);

  if (isSupabaseConfigured) {
    try {
      let targetClinicianId = clinicianId;
      if (!isValidUuid(targetClinicianId)) {
        const { data: authData } = await supabase.auth.getUser();
        if (authData?.user?.id && isValidUuid(authData.user.id)) {
          targetClinicianId = authData.user.id;
          console.log('⚡ [ClinicianCaseload] Resolved clinicianId from active session:', targetClinicianId);
        } else {
          console.warn('⚠️ [ClinicianCaseload] Clinician ID is not a valid UUID:', clinicianId);
          return [];
        }
      }

      // Query patients assigned to this clinician
      const { data: assignedPatients, error: patError } = await supabase
        .from('patient_profiles')
        .select(`
          user_id,
          condition,
          condition_category,
          primary_injury,
          date_of_birth,
          assigned_clinician_id,
          profile:user_id (
            id,
            full_name,
            email,
            created_at
          )
        `)
        .eq('assigned_clinician_id', targetClinicianId);

      console.log('⚡ [ClinicianCaseload] Query result for assigned patients:', {
        count: assignedPatients?.length || 0,
        error: patError,
      });

      if (!patError && assignedPatients) {
        if (assignedPatients.length === 0) {
          console.log('✅ [ClinicianCaseload] Clinician has 0 assigned patients in database.');
          return [];
        }

        // Query details and telemetry for each patient in caseload
        const caseloadResults: MockPatientDetail[] = await Promise.all(
          assignedPatients.map(async (pat: any) => {
            const patientId = pat.user_id;
            const profileData = Array.isArray(pat.profile) ? pat.profile[0] : pat.profile;
            const patientName = profileData?.full_name || profileData?.email?.split('@')[0] || 'Patient ' + patientId.slice(0, 5);
            const patientEmail = profileData?.email || 'patient@example.com';
            const condition = pat.condition || 'Post-Stroke Motor Rehabilitation';

            // 1. Fetch prescription
            const { data: rxData } = await supabase
              .from('prescriptions')
              .select('*')
              .eq('patient_id', patientId)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();

            const prescription = rxData || {
              id: `rx-${patientId}`,
              patient_id: patientId,
              clinician_id: clinicianId,
              exercise_type: 'knee_extension' as ExerciseType,
              target_angle: 110,
              sets: 3,
              reps: 10,
              frequency_per_week: 5,
              notes: 'Focus on terminal pause and smooth cadence.',
              created_at: new Date().toISOString(),
            };

            // 2. Fetch sessions and reps
            const { data: sessions, error: sessErr } = await supabase
              .from('sessions')
              .select(`
                id,
                exercise_type,
                started_at,
                ended_at,
                session_reps (
                  id,
                  rep_number,
                  peak_angle,
                  min_angle,
                  rom_range,
                  target_met,
                  compensation_flags,
                  created_at
                )
              `)
              .eq('patient_id', patientId)
              .order('started_at', { ascending: true });

            if (sessErr) {
              console.error('❌ [ClinicianCaseload] Error querying sessions for patient:', patientId, sessErr);
            }

            const romHistory: any[] = [];
            const sessionsHistory: any[] = [];
            let totalRepsCompleted = 0;
            let lastRepList: any[] = [];

            if (sessions && sessions.length > 0) {
              sessions.forEach((s: any, idx: number) => {
                const reps = s.session_reps || [];
                totalRepsCompleted += reps.length;
                lastRepList = reps;

                const avgPeak = reps.length > 0
                  ? Math.round(reps.reduce((acc: number, r: any) => acc + (Number(r.peak_angle) || 0), 0) / reps.length)
                  : 0;

                const dateShort = new Date(s.started_at).toLocaleDateString([], { month: 'short', day: 'numeric' });

                romHistory.push({
                  session: `S-${idx + 1}`,
                  date: dateShort,
                  romAngle: avgPeak,
                  targetAngle: prescription.target_angle,
                  targetMet: avgPeak >= prescription.target_angle - 5,
                });

                const isToday = new Date().toDateString() === new Date(s.started_at).toDateString();
                const timeStr = new Date(s.started_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                sessionsHistory.unshift({
                  id: s.id,
                  exerciseType: s.exercise_type === 'knee_extension' ? 'Knee Extension' : 'Shoulder Raise',
                  date: isToday ? `Today, ${timeStr}` : `${dateShort}, ${timeStr}`,
                  durationMinutes: s.ended_at ? Math.max(1, Math.round((new Date(s.ended_at).getTime() - new Date(s.started_at).getTime()) / 60000)) : 10,
                  repsCompleted: reps.length,
                  targetReps: prescription.sets * prescription.reps,
                  avgRom: avgPeak,
                  compensationFlags: avgPeak >= prescription.target_angle ? ['Target Met', 'Stable posture'] : ['Partial Range'],
                });
              });
            }

            // Requirement 5: Weekly adherence calculated identically to patient dashboard
            const startOfWeek = getStartOfCurrentWeek();
            const completedSessionsThisWeek = (sessions || []).filter((s: any) => {
              const d = new Date(s.started_at);
              return !isNaN(d.getTime()) && d >= startOfWeek;
            }).length;

            const prescribedSessionsThisWeek = prescription.frequency_per_week || 5;
            const weeklyAdherence = prescribedSessionsThisWeek > 0
              ? Math.min(100, Math.round((completedSessionsThisWeek / prescribedSessionsThisWeek) * 100))
              : 0;

            const compliance = weeklyAdherence;

            const angleDeviationData = lastRepList.map((r: any) => ({
              repNumber: r.rep_number,
              measuredAngle: Math.round(Number(r.peak_angle)),
              prescribedAngle: prescription.target_angle,
              deviation: Math.round(Number(r.peak_angle) - prescription.target_angle),
            }));

            // Risk alert if low compliance or low ROM after having sessions
            let riskAlert = null;
            if (romHistory.length > 0 && compliance < 50) {
              riskAlert = {
                type: 'warning' as const,
                message: `Adherence dropped to ${compliance}%. Session reminder recommended.`,
                date: 'Active',
              };
            }

            return {
              id: patientId,
              name: patientName,
              email: patientEmail,
              condition: condition,
              conditionCategory: pat.condition_category || null,
              primaryInjury: pat.primary_injury || null,
              recoveryStage: romHistory.length > 0 ? `Active (${romHistory.length} Sessions)` : 'Awaiting 1st Session',
              compliance: compliance,
              assignedClinician: {
                id: clinicianId,
                name: 'Your Care Provider',
                credentials: 'PT, DPT',
                specialty: 'Neurologic Rehabilitation',
              },
              riskAlert,
              prescription,
              romHistory,
              sessionsHistory,
              angleDeviationData,
            };
          })
        );

        console.log(`✅ [ClinicianCaseload] Successfully compiled ${caseloadResults.length} real patient records.`);
        return caseloadResults;
      }

      return [];
    } catch (err) {
      console.error('❌ [ClinicianCaseload] Error querying caseload:', err);
      return [];
    }
  }

  // Fallback to mock data and registered demo patients for offline demo mode
  console.log('⚡ [ClinicianCaseload] Compiling demo caseload with registered demo patients...');
  const baseMockPatients = getMockPatients();

  try {
    const demoAccounts = getStoredDemoAccounts().filter(a => a.role === 'patient');
    const weekStart = getStartOfCurrentWeek();

    const registeredDemoPatients: MockPatientDetail[] = demoAccounts.map((account) => {
      const demoSessions = getStoredDemoSessions(account.id);
      const thisWeekSessions = demoSessions.filter(s => new Date(s.startedAt) >= weekStart);
      const completedSessionsThisWeek = thisWeekSessions.length;
      const prescribedSessionsThisWeek = 5;
      const compliance = Math.min(100, Math.round((completedSessionsThisWeek / prescribedSessionsThisWeek) * 100));

      const targetAngle = 110;
      const romHistory = demoSessions.slice().reverse().map((s, idx) => ({
        session: `S-${idx + 1}`,
        date: new Date(s.startedAt).toLocaleDateString([], { month: 'short', day: 'numeric' }),
        romAngle: s.avgPeakAngle,
        targetAngle: targetAngle,
        targetMet: s.avgPeakAngle >= targetAngle - 5,
      }));

      const sessionsHistory = demoSessions.map(s => {
        const exerciseLabel = s.exerciseType === 'knee_extension' ? 'Knee Extension' : 'Shoulder Raise';
        return {
          id: s.id,
          exerciseType: exerciseLabel,
          date: `Today, ${new Date(s.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
          durationMinutes: s.durationMinutes,
          repsCompleted: s.totalReps,
          targetReps: 30,
          avgRom: s.avgPeakAngle,
          compensationFlags: s.avgPeakAngle >= targetAngle ? ['Target Met', 'Stable posture'] : ['Good Effort'],
        };
      });

      return {
        id: account.id,
        name: account.full_name || 'Patient ' + account.email.split('@')[0],
        email: account.email,
        condition: 'Stroke Rehabilitation — Knee Extension',
        conditionCategory: 'stroke',
        primaryInjury: 'stroke_knee',
        recoveryStage: romHistory.length > 0 ? `Active (${romHistory.length} Sessions)` : 'Awaiting 1st Session',
        compliance,
        assignedClinician: {
          id: clinicianId || 'c-001',
          name: 'Dr. Sarah Chen, PT',
          credentials: 'PT, DPT',
          specialty: 'Neurologic Rehabilitation',
        },
        riskAlert: romHistory.length > 0 && compliance < 50 ? {
          type: 'warning' as const,
          message: `Adherence dropped to ${compliance}%. Session reminder recommended.`,
          date: 'Active',
        } : null,
        prescription: {
          id: `rx-${account.id}`,
          patient_id: account.id,
          clinician_id: clinicianId || 'c-001',
          exercise_type: 'knee_extension' as ExerciseType,
          target_angle: 110,
          sets: 3,
          reps: 10,
          frequency_per_week: 5,
          notes: 'Focus on full terminal extension with a 2-second isometric pause.',
          created_at: account.created_at,
        },
        romHistory,
        sessionsHistory,
        angleDeviationData: [],
      };
    });

    return [...registeredDemoPatients, ...baseMockPatients];
  } catch (err) {
    console.warn('Error compiling demo caseload:', err);
    return baseMockPatients;
  }
}

/**
 * Update a patient's prescription in Supabase (or fallback store).
 */
export async function updateClinicianPrescription(
  patientId: string,
  clinicianId: string,
  prescriptionData: {
    exercise_type: ExerciseType;
    target_angle: number;
    sets: number;
    reps: number;
    frequency_per_week: number;
    notes?: string;
  }
): Promise<{ success: boolean; error?: string }> {
  if (isSupabaseConfigured) {
    try {
      console.log('⚡ [ClinicianService] Updating prescription in Supabase for patient:', patientId);

      const { data, error } = await supabase
        .from('prescriptions')
        .insert([
          {
            patient_id: patientId,
            clinician_id: clinicianId,
            exercise_type: prescriptionData.exercise_type,
            target_angle: prescriptionData.target_angle,
            sets: prescriptionData.sets,
            reps: prescriptionData.reps,
            frequency_per_week: prescriptionData.frequency_per_week,
            notes: prescriptionData.notes || '',
          },
        ])
        .select()
        .single();

      if (error) {
        console.error('❌ [ClinicianService] Failed to update prescription:', error);
        return { success: false, error: error.message };
      }

      console.log('✅ [ClinicianService] Prescription updated in Supabase:', data);
      return { success: true };
    } catch (err: any) {
      console.error('❌ [ClinicianService] Exception updating prescription:', err);
      return { success: false, error: err.message || 'Failed to update prescription' };
    }
  }

  return { success: true };
}
