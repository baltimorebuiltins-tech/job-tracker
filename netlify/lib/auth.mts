// Returns null when the caller is signed in to the tracker, or an error response when not.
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
    if (res.ok) return null;
  }
  return Response.json({ error: "Please sign in again, then retry." }, { status: 401 });
}
