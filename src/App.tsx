import { useState, useEffect, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Routes, Route, useNavigate, Navigate } from 'react-router-dom';
import { Loader } from './components/ui/loader';
import { WaitlistModal } from './components/ui/WaitlistModal';
import { SmoothScroll } from './components/SmoothScroll';
import { useAuth } from './hooks/useAuth';
import { WAITLIST_MODE } from './lib/featureFlags';
import './lib/authLinkError';
import 'lenis/dist/lenis.css';
import './App.css';

// ─── Route-level code splitting ───────────────────────────────────────────────
// Every page loads as its own chunk so visitors only download the code for the
// route they're on. The Suspense fallback is a black screen + loader, matching
// the existing splash/auth loaders, so transitions look seamless.
const LandingPage       = lazy(() => import('./pages/Landing'));
const PricingStandalone = lazy(() => import('./pages/PricingStandalone'));
const NetworkStandalone  = lazy(() => import('./pages/NetworkStandalone'));
const ClientAccess = lazy(() => import('./pages/client/ClientAccess').then(m => ({ default: m.ClientAccess })));
const AccountSection = lazy(() => import('./pages/dashboard/AccountSection').then(m => ({ default: m.AccountSection })));
const ClientDashboard    = lazy(() => import('./pages/ClientDashboard'));
const StudioPreview = lazy(() => import('./pages/StudioPreview'));
const ClientPortal       = lazy(() => import('./pages/portal/ClientPortal'));
const PortalAdmin        = lazy(() => import('./pages/portal/PortalAdmin'));
const AppPageV1         = lazy(() => import('./pages/AppPageV1'));
const AppPageV2         = lazy(() => import('./pages/AppPageV2'));
const PrivacyPolicy     = lazy(() => import('./pages/PrivacyPolicy'));
const NotFoundPage      = lazy(() => import('./pages/NotFound').then(m => ({ default: m.NotFoundPage })));

const CampaignsPage      = lazy(() => import('./pages/Campaigns').then(m => ({ default: m.CampaignsPage })));
const Dashboard          = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));
const JoinPage           = lazy(() => import('./pages/JoinPage').then(m => ({ default: m.JoinPage })));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPassword').then(m => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage  = lazy(() => import('./pages/ResetPassword').then(m => ({ default: m.ResetPasswordPage })));
const ContactCardPage    = lazy(() => import('./pages/ContactCard').then(m => ({ default: m.ContactCardPage })));
const AdminDashboard     = lazy(() => import('./pages/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const CreatorOnboarding  = lazy(() => import('./pages/CreatorOnboarding').then(m => ({ default: m.CreatorOnboarding })));
const WaitlistPage       = lazy(() => import('./pages/WaitlistPage').then(m => ({ default: m.WaitlistPage })));
const OfferPage          = lazy(() => import('./pages/offers/OfferPage').then(m => ({ default: m.OfferPage })));
const SignUpPage         = lazy(() => import('./pages/SignUp').then(m => ({ default: m.SignUpPage })));
const LoginPage          = lazy(() => import('./pages/Login').then(m => ({ default: m.LoginPage })));
const OnboardingFlow     = lazy(() => import('./components/ui/OnboardingFlow').then(m => ({ default: m.OnboardingFlow })));

// Dashboard sections — each its own chunk, loaded when the tab is opened
const ArtistOverview    = lazy(() => import('./components/dashboard/ArtistOverview').then(m => ({ default: m.ArtistOverview })));
const HomeSection       = lazy(() => import('./pages/dashboard/HomeSection').then(m => ({ default: m.HomeSection })));
const RolloutsSection   = lazy(() => import('./components/dashboard/RolloutsSection').then(m => ({ default: m.RolloutsSection })));
const AnalyticsSection  = lazy(() => import('./components/dashboard/AnalyticsSection').then(m => ({ default: m.AnalyticsSection })));
const LearnSection      = lazy(() => import('./components/dashboard/LearnSection').then(m => ({ default: m.LearnSection })));
const StudioSection     = lazy(() => import('./components/dashboard/StudioSection').then(m => ({ default: m.StudioSection })));
const ProfileSection    = lazy(() => import('./components/dashboard/ProfileSection').then(m => ({ default: m.ProfileSection })));
const MvpPreviewPage    = lazy(() => import('./pages/dashboard/MvpPreviewPage').then(m => ({ default: m.MvpPreviewPage })));

// ─── Page-level splash (shows once per session for 1.5s) ──────────────────────
const SPLASH_KEY = 'gup_splash_shown';

function PageSplash({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 1500);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <motion.div
      className="fixed inset-0 z-[9999] bg-black flex flex-col items-center justify-center gap-8"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.5, ease: 'easeInOut' } }}
    >
      <Loader />
      <p className="text-white/20 text-[10px] font-black uppercase tracking-[0.4em]">GrounduP Artist OS</p>
    </motion.div>
  );
}

// Loading spinner shown while session resolves or a route chunk downloads
function AuthLoader() {
  return (
    <div className="fixed inset-0 bg-black flex items-center justify-center">
      <Loader />
    </div>
  );
}

// Guard: redirect to /login if not authenticated
function RequireAuth({ children, loginTo = "/login" }: { children: React.ReactNode; loginTo?: string }) {
  const { user, loading } = useAuth();
  if (loading) return <AuthLoader />;
  if (!user) return <Navigate to={loginTo} replace />;
  if (user.mustChangePassword) return <Navigate to="/reset-password" replace />;
  return <>{children}</>;
}

// Guard: redirect to /dashboard if already authenticated
function RedirectIfAuthed({ children, destination = "/dashboard" }: { children: React.ReactNode; destination?: string }) {
  const { user, loading } = useAuth();
  if (loading) return <AuthLoader />;
  if (user) return <Navigate to={user.mustChangePassword ? "/reset-password" : destination} replace />;
  return <>{children}</>;
}

// ─── Onboarding (legacy preview flow) ────────────────────────────────────────
function OnboardingPage() {
  const navigate = useNavigate();
  return <OnboardingFlow onComplete={() => navigate('/dashboard')} onSkip={() => navigate('/dashboard')} />;
}

function App() {
  const [showSplash, setShowSplash] = useState(() => {
    // Show once per browser session
    if (sessionStorage.getItem(SPLASH_KEY)) return false;
    sessionStorage.setItem(SPLASH_KEY, '1');
    return true;
  });

  return (
    <SmoothScroll>
      <AnimatePresence>
        {showSplash && <PageSplash key="splash" onDone={() => setShowSplash(false)} />}
      </AnimatePresence>
      {WAITLIST_MODE && <WaitlistModal />}
      <Suspense fallback={<AuthLoader />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/pricing" element={<PricingStandalone />} />
          <Route path="/network" element={<NetworkStandalone />} />
          <Route path="/client" element={<RequireAuth loginTo="/client/login"><Navigate to="/portal" replace /></RequireAuth>} />
          <Route path="/client/signup" element={<RedirectIfAuthed destination="/portal"><ClientAccess mode="signup" /></RedirectIfAuthed>} />
          <Route path="/client/login" element={<RedirectIfAuthed destination="/portal"><ClientAccess mode="login" /></RedirectIfAuthed>} />
          <Route path="/client/:slug" element={<ClientDashboard />} />
          {/* Client campaign portal (budget → build → invoice → tracking) + its admin */}
          <Route path="/portal" element={<ClientPortal />} />
          <Route path="/studio-preview" element={<StudioPreview />} />
          <Route path="/portal/signup" element={<Navigate to="/client/signup" replace />} />
          <Route path="/portal/admin" element={<PortalAdmin />} />
          <Route path="/app" element={<AppPageV2 />} />
          <Route path="/app-v1" element={<AppPageV1 />} />
          <Route path="/app-v2" element={<AppPageV2 />} />
          <Route path="/get-app" element={<Navigate to="/app" replace />} />
          <Route path="/campaigns" element={<CampaignsPage />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route
            path="/signup"
            element={
              <RedirectIfAuthed>
                <SignUpPage
                  onComplete={() => window.location.replace('/dashboard')}
                  onSwitchToLogin={() => window.location.replace('/login')}
                />
              </RedirectIfAuthed>
            }
          />
          <Route
            path="/login"
            element={
              <RedirectIfAuthed>
                <LoginPage
                  onSuccess={() => window.location.replace('/dashboard')}
                  onSwitchToSignUp={() => window.location.replace('/signup')}
                />
              </RedirectIfAuthed>
            }
          />
          <Route
            path="/dashboard"
            element={
              <RequireAuth>
                <Dashboard />
              </RequireAuth>
            }
          >
            <Route index element={<Navigate to="home" replace />} />
            <Route path="account" element={<AccountSection />} />
            <Route path="home" element={<ArtistOverview />} />
            <Route path="campaigns" element={<ClientPortal embedded />} />
            <Route path="overview" element={<HomeSection />} />
            <Route path="rollouts" element={<RolloutsSection />} />
            <Route path="analytics" element={<AnalyticsSection />} />
            {/* Keep old dashboard URLs working. */}
            <Route path="scheduler" element={<Navigate to="../campaigns" replace />} />
            <Route path="influencers" element={<Navigate to="../campaigns" replace />} />

            {/* Curator merged into Influencer Outreach — keep route as redirect */}
            <Route path="curator" element={<Navigate to="../campaigns" replace />} />

            {/* Knowledge Base is open — Video Library free, PDFs/Articles gated to Pro+ */}
            <Route path="learn"  element={<LearnSection />} />

            {/* Preview routes (Coming Soon teaser pages) */}
            <Route path="studio" element={<StudioSection />} />
            <Route path="team"   element={<MvpPreviewPage feature="Team" />} />
            <Route path="profile" element={<ProfileSection />} />
          </Route>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          {/* Team invite accept — public, no auth required */}
          <Route path="/join/:token" element={<JoinPage />} />
          {/* Contact card — one-tap Add to Contacts for iMessage users */}
          <Route path="/contact" element={<ContactCardPage />} />
          {/* Internal admin dashboard */}
          <Route path="/admin" element={<AdminDashboard />} />

          {/* UGC creator / influencer onboarding — public link to send to creators */}
          <Route path="/creators" element={<CreatorOnboarding />} />
          {/* Legal */}
          <Route path="/privacy" element={<PrivacyPolicy />} />

          {/* Email waitlist — same iMessage mock visual, captures email */}
          <Route path="/waitlist" element={<WaitlistPage />} />

          {/* /mvp is the REAL app (Expo web build) served as static
              files from public/mvp — see public/_redirects. */}

          {/* Offer landing pages — all funnel to iMessage onboarding */}
          <Route path="/free"      element={<OfferPage offerId="free" />} />
          <Route path="/curators"  element={<OfferPage offerId="curators" />} />
          <Route path="/ads"       element={<OfferPage offerId="ads" />} />
          <Route path="/rollout"   element={<OfferPage offerId="rollout" />} />
          <Route path="/manager"   element={<OfferPage offerId="manager" />} />
          <Route path="/comeback"  element={<OfferPage offerId="comeback" />} />
          {/* Catch-all — public/_redirects serves this with a real 404 status */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </SmoothScroll>
  );
}

export default App;
