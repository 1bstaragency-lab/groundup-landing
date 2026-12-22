export interface AuthUser {
  id: string;
  email: string;
  artistName?: string;
  genre?: string;
  bio?: string;
  tone?: ArtistTone;
  onboardingComplete?: boolean;
  mustChangePassword?: boolean;
  emailConfirmed?: boolean;
}

export type ArtistTone =
  | 'Assistant Manager'
  | 'Your Boy'
  | 'Label Rep'
  | 'Road Manager'
  | 'Creative Partner';

export type PlanTier = 'free' | 'pro' | 'growth';

export interface ArtistProfile {
  user_id: string;
  artist_name: string;
  genre: string;
  bio: string;
  tone: ArtistTone;
  onboarding_complete: boolean;
  plan_tier: PlanTier;
  created_at?: string;
  updated_at?: string;
}

export interface SignUpCredentials {
  email: string;
  password: string;
  artistName: string;
  emailRedirectPath?: "/client" | "/dashboard";
}

export interface SignInCredentials {
  email: string;
  password: string;
}

export interface AuthContextValue {
  user: AuthUser | null;
  profile: ArtistProfile | null;
  loading: boolean;
  emailJustConfirmed: boolean;
  clearEmailConfirmed: () => void;
  signUp: (credentials: SignUpCredentials) => Promise<{ error: string | null; needsEmailConfirmation?: boolean; alreadyRegistered?: boolean }>;
  signIn: (credentials: SignInCredentials) => Promise<{ error: string | null; mustChangePassword?: boolean }>;
  signOut: () => Promise<void>;
  saveProfile: (profile: Omit<ArtistProfile, 'user_id' | 'created_at' | 'updated_at'>) => Promise<{ error: string | null }>;
  refreshProfile: () => Promise<void>;
  resetPasswordForEmail: (email: string) => Promise<{ error: string | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: string | null }>;
  resendVerificationEmail: (email: string, redirectPath?: "/client" | "/dashboard") => Promise<{ error: string | null }>;
}
