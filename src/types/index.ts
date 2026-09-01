export type UserRole = 'patient' | 'clinician';
export type ExerciseType = 'knee_extension' | 'shoulder_raise';
export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export interface UserProfile {
  id: string;
  role: UserRole;
  full_name?: string | null;
  email?: string;
  phone?: string | null;
  created_at?: string;
}

export interface PatientProfile {
  user_id: string;
  date_of_birth?: string | null;
  condition?: string | null;
  assigned_clinician_id?: string | null;
}

export interface ClinicianProfile {
  user_id: string;
  credentials?: string | null;
  specialty?: string | null;
}

export interface Prescription {
  id: string;
  patient_id: string;
  clinician_id: string;
  exercise_type: ExerciseType;
  target_angle: number;
  sets: number;
  reps: number;
  frequency_per_week: number;
  notes?: string | null;
  created_at: string;
}

export interface Session {
  id: string;
  patient_id: string;
  prescription_id?: string | null;
  exercise_type: string;
  started_at: string;
  ended_at?: string | null;
}

export interface SessionRep {
  id: string;
  session_id: string;
  rep_number: number;
  peak_angle: number;
  min_angle: number;
  rom_range: number;
  target_met: boolean;
  compensation_flags?: string[];
  created_at: string;
}

export interface Message {
  id: string;
  thread_id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
}

export interface Appointment {
  id: string;
  patient_id: string;
  clinician_id: string;
  scheduled_at: string;
  status: AppointmentStatus;
}

export interface AuthContextType {
  user: any | null;
  profile: UserProfile | null;
  loading: boolean;
  isDemoMode: boolean;
  isSupabaseConfigured: boolean;
  signIn: (email: string, password: string, role?: UserRole) => Promise<{ error: string | null }>;
  signUp: (
    email: string,
    password: string,
    role: UserRole,
    fullName?: string,
    assignedClinicianId?: string
  ) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  switchDemoUser: (role: UserRole) => void;
}
