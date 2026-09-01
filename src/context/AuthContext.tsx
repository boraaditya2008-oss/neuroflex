import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { AuthContextType, UserProfile, UserRole } from '../types';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const DEMO_STORAGE_KEY = 'neuroflex_demo_user';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<any | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(!isSupabaseConfigured);

  // Fetch or create profile from Supabase
  const fetchProfile = async (userId: string, userEmail: string, fallbackRole?: UserRole) => {
    if (!isSupabaseConfigured) return;

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) {
        // If profile doesn't exist yet, insert it
        const newRole = fallbackRole || 'patient';
        const { data: inserted, error: insertError } = await supabase
          .from('profiles')
          .insert([
            {
              id: userId,
              email: userEmail,
              role: newRole,
              full_name: userEmail.split('@')[0],
            }
          ])
          .select()
          .single();

        if (!insertError && inserted) {
          setProfile(inserted as UserProfile);
        } else {
          // Fallback minimal profile
          setProfile({
            id: userId,
            email: userEmail,
            role: newRole,
            full_name: userEmail.split('@')[0]
          });
        }
      } else if (data) {
        setProfile(data as UserProfile);
      }
    } catch (err) {
      console.error('Error fetching profile:', err);
    }
  };

  useEffect(() => {
    let isMounted = true;

    if (isSupabaseConfigured) {
      // Check active Supabase session
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (!isMounted) return;
        if (session?.user) {
          setUser(session.user);
          const metaRole = session.user.user_metadata?.role as UserRole;
          fetchProfile(session.user.id, session.user.email || '', metaRole).finally(() => {
            if (isMounted) setLoading(false);
          });
        } else {
          setUser(null);
          setProfile(null);
          setLoading(false);
        }
      });

      // Listen to Supabase auth changes
      const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
        if (!isMounted) return;
        if (session?.user) {
          setUser(session.user);
          const metaRole = session.user.user_metadata?.role as UserRole;
          await fetchProfile(session.user.id, session.user.email || '', metaRole);
        } else {
          setUser(null);
          setProfile(null);
        }
        setLoading(false);
      });

      return () => {
        isMounted = false;
        subscription.unsubscribe();
      };
    } else {
      // Check demo user in localStorage
      const savedDemo = localStorage.getItem(DEMO_STORAGE_KEY);
      if (savedDemo) {
        try {
          const parsed = JSON.parse(savedDemo);
          setUser({ id: parsed.id, email: parsed.email });
          setProfile(parsed);
        } catch (e) {
          localStorage.removeItem(DEMO_STORAGE_KEY);
        }
      }
      setLoading(false);
      setIsDemoMode(true);
    }
  }, []);

  const switchDemoUser = (role: UserRole) => {
    const demoProfile: UserProfile = {
      id: `demo-${role}-${Date.now()}`,
      email: role === 'patient' ? 'robert.patient@example.com' : 'dr.sarah.clinician@example.com',
      role: role,
      full_name: role === 'patient' ? 'Robert Miller' : 'Dr. Sarah Chen, PT',
      phone: role === 'patient' ? '+1 (555) 234-5678' : '+1 (555) 876-5432',
      created_at: new Date().toISOString(),
    };
    setUser({ id: demoProfile.id, email: demoProfile.email });
    setProfile(demoProfile);
    setIsDemoMode(true);
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoProfile));
  };

  const signIn = async (email: string, password: string, fallbackRole?: UserRole) => {
    if (!isSupabaseConfigured) {
      // In demo mode, sign in dynamically as requested role
      const role = fallbackRole || (email.toLowerCase().includes('clinician') || email.toLowerCase().includes('dr') ? 'clinician' : 'patient');
      const demoProfile: UserProfile = {
        id: `demo-${Date.now()}`,
        email,
        role,
        full_name: email.split('@')[0].replace(/[._]/g, ' '),
        created_at: new Date().toISOString(),
      };
      setUser({ id: demoProfile.id, email });
      setProfile(demoProfile);
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoProfile));
      return { error: null };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        return { error: error.message };
      }

      if (data.user) {
        setUser(data.user);
        const metaRole = (data.user.user_metadata?.role || fallbackRole) as UserRole;
        await fetchProfile(data.user.id, data.user.email || email, metaRole);
      }

      return { error: null };
    } catch (err: any) {
      return { error: err.message || 'An unexpected error occurred.' };
    }
  };

  const signUp = async (
    email: string,
    password: string,
    role: UserRole,
    fullName?: string,
    assignedClinicianId?: string
  ) => {
    if (!isSupabaseConfigured) {
      // In demo mode, sign up immediately
      const demoProfile: UserProfile = {
        id: `demo-${Date.now()}`,
        email,
        role,
        full_name: fullName || email.split('@')[0].replace(/[._]/g, ' '),
        created_at: new Date().toISOString(),
      };
      setUser({ id: demoProfile.id, email });
      setProfile(demoProfile);
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoProfile));
      return { error: null };
    }

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            role,
            full_name: fullName || email.split('@')[0],
          }
        }
      });

      if (error) {
        return { error: error.message };
      }

      if (data.user) {
        setUser(data.user);
        
        // 1. Explicitly upsert profile
        await supabase.from('profiles').upsert({
          id: data.user.id,
          email: data.user.email || email,
          role: role,
          full_name: fullName || email.split('@')[0],
        });

        // 2. If patient, explicitly upsert patient_profiles with assigned_clinician_id
        if (role === 'patient') {
          console.log('⚡ [AuthContext] Setting patient_profiles assigned_clinician_id:', assignedClinicianId);
          await supabase.from('patient_profiles').upsert({
            user_id: data.user.id,
            assigned_clinician_id: assignedClinicianId || null,
            condition: 'Post-Stroke Motor Rehabilitation',
          });

          // 3. If clinician assigned, initialize default prescription
          if (assignedClinicianId) {
            await supabase.from('prescriptions').insert([
              {
                patient_id: data.user.id,
                clinician_id: assignedClinicianId,
                exercise_type: 'knee_extension',
                target_angle: 110,
                sets: 3,
                reps: 10,
                frequency_per_week: 5,
                notes: 'Focus on full terminal extension with a 2-second isometric pause.',
              },
            ]);
          }
        } else if (role === 'clinician') {
          await supabase.from('clinician_profiles').upsert({
            user_id: data.user.id,
            credentials: 'Board Certified Neurologic Specialist (NCS)',
            specialty: 'Post-Stroke Motor Neuro-Rehabilitation',
          });
        }

        await fetchProfile(data.user.id, data.user.email || email, role);
      }

      return { error: null };
    } catch (err: any) {
      return { error: err.message || 'Failed to sign up.' };
    }
  };

  const signOut = async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    localStorage.removeItem(DEMO_STORAGE_KEY);
    setUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        isDemoMode,
        isSupabaseConfigured,
        signIn,
        signUp,
        signOut,
        switchDemoUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
