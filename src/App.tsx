import { useEffect, useState } from "react";
import { Routes, Route } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { openedFromResetLink, supabase } from "./supabaseClient";
import Login from "./pages/Login";
import Board from "./pages/Board";
import SetPassword from "./pages/SetPassword";
import CustomerSharePage from "./pages/CustomerSharePage";

function AuthGate() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [settingPassword, setSettingPassword] = useState(openedFromResetLink);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "PASSWORD_RECOVERY") setSettingPassword(true);
      if (event === "SIGNED_OUT") setSettingPassword(false);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  if (loading) {
    return <div className="center-screen">Loading…</div>;
  }

  if (!session) return <Login />;

  if (settingPassword) {
    return (
      <SetPassword
        email={session.user.email ?? ""}
        onDone={() => setSettingPassword(false)}
      />
    );
  }

  return (
    <Board session={session} onChangePassword={() => setSettingPassword(true)} />
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/share/:token" element={<CustomerSharePage />} />
      <Route path="*" element={<AuthGate />} />
    </Routes>
  );
}
