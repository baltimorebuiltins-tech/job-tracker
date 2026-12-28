// Returns null when the caller is signed in as an admin, or an error response when not.
// Member accounts are view-only, so they cannot add or delete files.
export async function requireSignIn(req: Request): Promise<Response | null> {
  const supabaseUrl = Netlify.env.get("VITE_SUPABASE_URL");
  const anonKey = Netlify.env.get("VITE_SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) {
    return Response.json({ error: "Server not configured" }, { status: 500 });
  }
  const authorization = req.headers.get("authorization") ?? "";
  if (/^Bearer \S+$/i.test(authorization)) {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: authorization },
    });
    if (res.ok) {
      const user = await res.json();
      const profile = await fetch(
        `${supabaseUrl}/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(user.id)}`,
        { headers: { apikey: anonKey, Authorization: authorization } }
      );
      const rows = profile.ok ? await profile.json() : [];
      if (rows[0]?.role === "admin") return null;
      return Response.json({ error: "This account is view-only." }, { status: 403 });
    }
  }
  return Response.json({ error: "Please sign in again, then retry." }, { status: 401 });
}
