import { supabase, isSupabaseConfigured } from './supabase';
import type { Appointment, AppointmentStatus } from '../types';

const DEMO_APPOINTMENTS_KEY = 'neuroflex_appointments_store';

export const initialMockAppointments: Appointment[] = [
  {
    id: 'apt-001',
    patient_id: 'p-001',
    clinician_id: 'c-001',
    scheduled_at: new Date(Date.now() + 86400000 * 2).toISOString().replace(/T.*/, 'T10:30:00Z'),
    status: 'confirmed',
  },
  {
    id: 'apt-002',
    patient_id: 'p-002',
    clinician_id: 'c-001',
    scheduled_at: new Date(Date.now() + 86400000 * 3).toISOString().replace(/T.*/, 'T14:00:00Z'),
    status: 'pending',
  },
  {
    id: 'apt-003',
    patient_id: 'p-003',
    clinician_id: 'c-001',
    scheduled_at: new Date(Date.now() + 86400000 * 1).toISOString().replace(/T.*/, 'T11:15:00Z'),
    status: 'pending',
  }
];

export async function fetchAppointments(userId: string, role: 'patient' | 'clinician'): Promise<Appointment[]> {
  if (isSupabaseConfigured) {
    try {
      const column = role === 'clinician' ? 'clinician_id' : 'patient_id';
      const { data, error } = await supabase
        .from('appointments')
        .select('*')
        .eq(column, userId)
        .order('scheduled_at', { ascending: true });

      if (!error && data) {
        return data as Appointment[];
      }
      return [];
    } catch (e) {
      console.warn('Supabase fetch appointments error:', e);
      return [];
    }
  }

  // Local fallback (only for offline demo mode)
  try {
    const raw = localStorage.getItem(DEMO_APPOINTMENTS_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    // ignore
  }

  return initialMockAppointments;
}

export async function requestAppointment(
  patientId: string,
  clinicianId: string,
  scheduledAt: string
): Promise<Appointment> {
  const newAppointment: Appointment = {
    id: `apt-${crypto.randomUUID()}`,
    patient_id: patientId,
    clinician_id: clinicianId,
    scheduled_at: scheduledAt,
    status: 'pending',
  };

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('appointments')
        .insert([
          {
            patient_id: patientId,
            clinician_id: clinicianId,
            scheduled_at: scheduledAt,
            status: 'pending',
          },
        ])
        .select()
        .single();

      if (!error && data) {
        return data as Appointment;
      }
    } catch (e) {
      console.warn('Supabase request appointment error:', e);
    }
  }

  // Save to local store
  try {
    const raw = localStorage.getItem(DEMO_APPOINTMENTS_KEY);
    const list: Appointment[] = raw ? JSON.parse(raw) : initialMockAppointments;
    list.push(newAppointment);
    localStorage.setItem(DEMO_APPOINTMENTS_KEY, JSON.stringify(list));
  } catch (e) {
    // ignore
  }

  return newAppointment;
}

export async function updateAppointmentStatus(
  appointmentId: string,
  status: AppointmentStatus
): Promise<boolean> {
  if (isSupabaseConfigured) {
    try {
      const { error } = await supabase
        .from('appointments')
        .update({ status })
        .eq('id', appointmentId);

      if (!error) return true;
    } catch (e) {
      console.warn('Supabase update appointment error:', e);
    }
  }

  // Save to local store
  try {
    const raw = localStorage.getItem(DEMO_APPOINTMENTS_KEY);
    const list: Appointment[] = raw ? JSON.parse(raw) : initialMockAppointments;
    const index = list.findIndex((a) => a.id === appointmentId);
    if (index !== -1) {
      list[index].status = status;
      localStorage.setItem(DEMO_APPOINTMENTS_KEY, JSON.stringify(list));
      return true;
    }
  } catch (e) {
    // ignore
  }

  return false;
}
