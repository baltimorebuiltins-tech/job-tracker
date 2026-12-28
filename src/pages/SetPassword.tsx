import { FormEvent, useState } from "react";
import { supabase } from "../supabaseClient";

type Props = {
  email: string;
  onDone: () => void;
};

export default function SetPassword({ email, onDone }: Props) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;
      setSaved(true);
    } catch (err: any) {
      setError(err.message ?? "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center-screen">
      <form className="auth-card" onSubmit={handleSubmit}>
        <img src="/logo.png" alt="Baltimore Built-Ins" className="auth-logo" />
        <p className="subtitle" style={{ textAlign: "center", marginTop: -8 }}>
          {saved ? "Password saved" : "Set a new password"}
        </p>

        {saved ? (
          <>
            <p className="notice-text">
              Next time, sign in with {email} and your new password.
            </p>
            <button type="button" onClick={onDone}>
              Go to my jobs
            </button>
          </>
        ) : (
          <>
            {/* Lets password managers save the new password under the right login. */}
            <label>
              Email
              <input type="email" value={email} readOnly autoComplete="username" />
            </label>
            <label>
              New password
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                autoComplete="new-password"
              />
            </label>
            <label>
              Type it again
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                minLength={6}
                autoComplete="new-password"
              />
            </label>

            {error && <p className="error-text">{error}</p>}

            <button type="submit" disabled={busy}>
              {busy ? "Please wait…" : "Save password"}
            </button>
            <button type="button" className="link-button" onClick={onDone}>
              Not now
            </button>
          </>
        )}
      </form>
    </div>
  );
}
