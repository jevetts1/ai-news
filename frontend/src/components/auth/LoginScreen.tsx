import { FormEvent, useState } from 'react';
import { KeyRound, LogIn, Mail, UserPlus } from 'lucide-react';
import type { LoginCredentials } from '../../types/auth';
import { BrandMark } from '../ui/BrandMark';

type AuthMode = 'sign-in' | 'sign-up';

interface LoginScreenProps {
  error: string | null;
  notice: string | null;
  onSignIn: (credentials: LoginCredentials) => Promise<void>;
  onSignUp: (credentials: LoginCredentials) => Promise<void>;
}

export const LoginScreen = ({ error, notice, onSignIn, onSignUp }: LoginScreenProps) => {
  const [mode, setMode] = useState<AuthMode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSignUp = mode === 'sign-up';

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    await (isSignUp ? onSignUp : onSignIn)({ email, password });
    setIsSubmitting(false);
  };

  return (
    <main className="auth-page">
      <section className="auth-panel" aria-label={isSignUp ? 'Sign up' : 'Sign in'}>
        <div className="auth-panel__intro">
          <div className="brand__icon">
            <BrandMark />
          </div>
          <span className="eyebrow">Signal Desk</span>
          <h1>{isSignUp ? 'Create your news workspace' : 'Sign in to your news workspace'}</h1>
          <p>
            {isSignUp
              ? 'Create a Supabase account to save feeds, LLM settings, and scored stories across devices.'
              : 'Use your account to manage feeds, LLM settings, and scored stories across devices.'}
          </p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-mode-switch" aria-label="Authentication mode">
            <button
              type="button"
              className={mode === 'sign-in' ? 'is-active' : ''}
              onClick={() => setMode('sign-in')}
            >
              Sign in
            </button>
            <button
              type="button"
              className={mode === 'sign-up' ? 'is-active' : ''}
              onClick={() => setMode('sign-up')}
            >
              Sign up
            </button>
          </div>

          <label>
            Email
            <div className="input-with-icon">
              <Mail size={17} aria-hidden="true" />
              <input
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                type="email"
                autoComplete="email"
              />
            </div>
          </label>

          <label>
            Password
            <div className="input-with-icon">
              <KeyRound size={17} aria-hidden="true" />
              <input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Minimum 8 characters"
                type="password"
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
              />
            </div>
          </label>

          {notice ? <div className="auth-notice">{notice}</div> : null}
          {error ? <div className="auth-error">{error}</div> : null}

          <button type="submit" className="primary-button" disabled={isSubmitting}>
            {isSignUp ? (
              <UserPlus size={16} aria-hidden="true" />
            ) : (
              <LogIn size={16} aria-hidden="true" />
            )}
            {isSubmitting ? (isSignUp ? 'Creating account' : 'Signing in') : isSignUp ? 'Sign up' : 'Sign in'}
          </button>

          <button
            type="button"
            className="ghost-button"
            onClick={() => {
              setEmail('demo@example.com');
              setPassword('demo-password');
            }}
          >
            Fill demo account
          </button>
        </form>
      </section>
    </main>
  );
};
