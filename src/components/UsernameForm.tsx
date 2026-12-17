import { useState, type FormEvent } from 'react';
import { claimUsername, USERNAME_PATTERN, UsernameTakenError } from '@/services/usernames';

interface Props {
  current?: string;
  submitLabel: string;
  onDone?: () => void;
}

export function UsernameForm({ current = '', submitLabel, onDone }: Props) {
  const [value, setValue] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!USERNAME_PATTERN.test(value)) {
      setError('Use 3–20 letters, numbers or underscores.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (value !== current) await claimUsername(value);
      onDone?.();
    } catch (e) {
      if (e instanceof UsernameTakenError) {
        setError('That username is taken.');
      } else {
        console.warn('[Second Screen] Could not save username:', e);
        setError("Couldn't save your username. Try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="username" onSubmit={submit}>
      <div className="row">
        <input
          aria-label="Username"
          placeholder="Username"
          value={value}
          maxLength={20}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setValue(e.target.value)}
        />
        <button className="primary" disabled={busy}>
          {submitLabel}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
