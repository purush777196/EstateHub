import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, KeyRound, MailCheck, ShieldCheck, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Input, Select } from '@/components/ui';
import { ROLE_META, SUPPORTED_CITIES } from '@/constants';
import { useAuthStore } from '@/store/authStore';
import type { UserRole } from '@/types';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { loginAsRole, loginWithEmail } = useAuthStore();
  const [email, setEmail] = useState('buyer@estatehub.demo');
  const [selectedRole, setSelectedRole] = useState<UserRole>('BUYER');

  const handleEmailLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const user = loginWithEmail(email);
    if (user) {
      toast.success(`Signed in (simulated) as ${user.name}`);
      navigate(ROLE_META[user.role].route);
      return;
    }
    // Fallback simulated login for custom demo emails via selected role
    const demo = loginAsRole(selectedRole);
    toast.success(`Entered simulated session as ${ROLE_META[demo.role].label}`);
    navigate(ROLE_META[demo.role].route);
  };

  return (
    <div className="grid w-full max-w-4xl gap-6 lg:grid-cols-2">
      <Card className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
        <div className="mb-4 space-y-1">
          <Badge variant="gold">Simulated Auth</Badge>
          <h1 className="font-display text-2xl font-bold">Sign In to EstateHub</h1>
          <p className="text-xs text-slate-500">
            Frontend-only simulated login. No real passwords or tokens are stored.
          </p>
        </div>

        <form onSubmit={handleEmailLogin} className="space-y-4">
          <label className="block text-xs font-semibold">
            Demo Email Address
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1"
            />
          </label>
          <label className="block text-xs font-semibold">
            Demo Role Selection
            <Select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as UserRole)}
              className="mt-1"
            >
              {(Object.keys(ROLE_META) as UserRole[]).map((role) => (
                <option key={role} value={role}>
                  {ROLE_META[role].label}
                </option>
              ))}
            </Select>
          </label>
          <Button type="submit" variant="secondary" className="w-full">
            Enter Demo Dashboard
          </Button>
        </form>

        <div className="mt-4 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
          <Link to="/forgot-password" className="text-[#059669] hover:underline">
            Forgot Password?
          </Link>
          <Link to="/register" className="text-[#059669] hover:underline">
            Create Demo Account
          </Link>
        </div>
      </Card>

      <Card className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
        <h2 className="font-display text-lg font-bold">1-Click 12-Dashboard Preview</h2>
        <p className="mb-3 text-xs text-slate-500">
          Jump straight into any stakeholder workspace immediately:
        </p>
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(ROLE_META) as UserRole[]).map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => {
                loginAsRole(role);
                toast.success(`Switched to ${ROLE_META[role].label}`);
                navigate(ROLE_META[role].route);
              }}
              className="rounded-xl border border-slate-200 p-2.5 text-left transition hover:border-[#059669] hover:bg-emerald-50/50 dark:border-slate-800 dark:hover:bg-emerald-950/30"
            >
              <p className="text-xs font-bold">{ROLE_META[role].label}</p>
              <p className="text-[10px] text-slate-500">{ROLE_META[role].route}</p>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const registerDemoUser = useAuthStore((s) => s.registerDemoUser);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91 98480 12345');
  const [city, setCity] = useState('Vijayawada');
  const [role, setRole] = useState<UserRole>('BUYER');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.includes('@')) {
      toast.error('Please enter your full name and a valid email.');
      return;
    }
    const created = registerDemoUser({ name: name.trim(), email: email.trim(), phone, city, role });
    toast.success(`Demo account created for ${created.name}`);
    navigate('/verify-email');
  };

  return (
    <Card className="w-full max-w-lg bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
      <div className="mb-4 flex items-center gap-2">
        <UserPlus className="h-5 w-5 text-[#059669]" />
        <h1 className="font-display text-2xl font-bold">Register Demo Account</h1>
      </div>
      <form onSubmit={handleSubmit} className="space-y-3">
        <Input placeholder="Full Name *" value={name} onChange={(e) => setName(e.target.value)} />
        <Input type="email" placeholder="Email Address *" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input placeholder="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <Select value={city} onChange={(e) => setCity(e.target.value)}>
            {SUPPORTED_CITIES.map((c) => (
              <option key={c.city} value={c.city}>{c.city}</option>
            ))}
          </Select>
          <Select value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            {(Object.keys(ROLE_META) as UserRole[]).map((r) => (
              <option key={r} value={r}>{ROLE_META[r].label}</option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="secondary" className="w-full">
          Continue to Simulated Verification
        </Button>
      </form>
      <p className="mt-4 text-center text-xs text-slate-500">
        Already have a demo profile? <Link to="/login" className="font-semibold text-[#059669]">Sign In</Link>
      </p>
    </Card>
  );
};

export const RoleSelectPage: React.FC = () => {
  const navigate = useNavigate();
  const loginAsRole = useAuthStore((s) => s.loginAsRole);
  return (
    <Card className="w-full max-w-5xl bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
      <div className="mb-5">
        <Badge variant="gold">Development & Demo Matrix</Badge>
        <h1 className="mt-2 font-display text-2xl font-bold">Select Any of the 12 EstateHub Dashboards</h1>
        <p className="text-xs text-slate-500">
          Frontend route protection is simulated for role previews. Click any card to launch its workspace.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.keys(ROLE_META) as UserRole[]).map((role, idx) => (
          <button
            key={role}
            type="button"
            onClick={() => {
              loginAsRole(role);
              navigate(ROLE_META[role].route);
            }}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 p-4 text-left transition hover:border-[#059669] hover:shadow-soft dark:border-slate-800"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-400">DASHBOARD {String(idx + 1).padStart(2, '0')}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${ROLE_META[role].badgeColor}`}>
                  {ROLE_META[role].route}
                </span>
              </div>
              <h2 className="mt-2 font-display text-base font-bold">{ROLE_META[role].label}</h2>
              <p className="mt-1 text-xs text-slate-500">{ROLE_META[role].description}</p>
            </div>
            <p className="mt-3 text-[11px] font-semibold text-[#059669]">{ROLE_META[role].teamMember}</p>
          </button>
        ))}
      </div>
    </Card>
  );
};

export const ForgotResetAuthPages: React.FC<{ mode: 'forgot' | 'reset' | 'email' | 'otp' }> = ({ mode }) => {
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.currentUser);
  const [val, setVal] = useState('');

  const titles = {
    forgot: 'Forgot Password (Simulated)',
    reset: 'Reset Password (Simulated)',
    email: 'Simulated Email Verification',
    otp: 'Simulated OTP Verification',
  };

  return (
    <Card className="w-full max-w-md bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
      <div className="mb-4 flex items-center gap-2">
        {mode === 'email' ? <MailCheck className="h-5 w-5 text-[#059669]" /> : <KeyRound className="h-5 w-5 text-[#D4AF37]" />}
        <h1 className="font-display text-xl font-bold">{titles[mode]}</h1>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          toast.success(`${titles[mode]} completed.`);
          if (mode === 'forgot') navigate('/reset-password');
          else if (mode === 'email') navigate('/verify-otp');
          else if (mode === 'otp') navigate(currentUser ? ROLE_META[currentUser.role].route : '/buyer');
          else navigate('/login');
        }}
        className="space-y-4"
      >
        <Input
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder={
            mode === 'forgot'
              ? 'Enter demo email...'
              : mode === 'reset'
              ? 'Enter new demo passphrase...'
              : mode === 'email'
              ? 'Demo token: EH-DEMO-2026'
              : 'Enter 6-digit demo OTP (e.g. 123456)'
          }
        />
        <Button type="submit" variant="secondary" className="w-full">
          <CheckCircle2 className="h-4 w-4" /> Continue
        </Button>
      </form>
    </Card>
  );
};

export const UserProfileSettingsPage: React.FC = () => {
  const { currentUser, updateCurrentUser } = useAuthStore();
  const [name, setName] = useState(currentUser?.name ?? '');
  const [city, setCity] = useState(currentUser?.city ?? 'Vijayawada');
  const [phone, setPhone] = useState(currentUser?.phone ?? '');
  const [bio, setBio] = useState(currentUser?.bio ?? '');

  if (!currentUser) {
    return (
      <Card>
        <p className="text-sm">No active demo session. Please sign in.</p>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <Card className="space-y-4">
        <div className="flex items-center gap-3">
          <img src={currentUser.avatar} alt={currentUser.name} className="h-14 w-14 rounded-full" />
          <div>
            <h1 className="font-display text-xl font-bold">{currentUser.name}</h1>
            <p className="text-xs text-[#059669]">{ROLE_META[currentUser.role].label} &bull; Simulated Profile</p>
          </div>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateCurrentUser({ name, city, phone, bio });
            toast.success('Demo profile preferences updated.');
          }}
          className="grid gap-3 sm:grid-cols-2"
        >
          <label className="text-xs font-semibold">
            Display Name
            <Input value={name} onChange={(e) => setName(e.target.value)} className="mt-1" />
          </label>
          <label className="text-xs font-semibold">
            City
            <Select value={city} onChange={(e) => setCity(e.target.value)} className="mt-1">
              {SUPPORTED_CITIES.map((c) => (
                <option key={c.city} value={c.city}>{c.city}</option>
              ))}
            </Select>
          </label>
          <label className="text-xs font-semibold sm:col-span-2">
            Phone
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1" />
          </label>
          <label className="text-xs font-semibold sm:col-span-2">
            Bio / Preferences
            <Input value={bio} onChange={(e) => setBio(e.target.value)} className="mt-1" />
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" variant="secondary">
              <ShieldCheck className="h-4 w-4" /> Save Profile Changes
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};
