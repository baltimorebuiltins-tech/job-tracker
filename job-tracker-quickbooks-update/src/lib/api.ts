import { supabase } from "../supabaseClient";

/** Calls one of the tracker's own server functions as the signed-in user. */
export async function apiPost(path: string, body: unknown): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  return fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${data.session?.access_token ?? ""}`,
    },
    body: JSON.stringify(body),
  });
}
