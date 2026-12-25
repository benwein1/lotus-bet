// Shared helpers for Betta Edge Functions (Deno runtime).
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/**
 * `fetch`, but patient about a clock that runs slightly ahead.
 *
 * A function that has just booted can hold a token stamped a fraction of a
 * second in the database's future, and PostgREST refuses it with "JWT issued at
 * future". Seen on the first live call `notify` ever took. An app this quiet
 * cold-starts often and the client swallows a failed announcement, so without
 * this the notification is simply never sent and nobody finds out.
 *
 * Retrying is safe for writes too: a 401 means the request never ran.
 */
const fetchPastClockSkew: typeof fetch = async (input, init) => {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(input, init);
    if (res.status !== 401 || attempt === 4) return res;
    if (!(await res.clone().text()).includes('issued at future')) return res;
    console.warn(`Token is ahead of the database clock, retry ${attempt}`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
};

/** Service-role client: bypasses RLS, used for the writes only the server may do. */
export function adminClient(): SupabaseClient {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false }, global: { fetch: fetchPastClockSkew } }
  );
}

/**
 * Resolve the caller from the incoming Authorization header. Every function
 * here acts on behalf of a signed-in user, never anonymously.
 */
export async function requireUser(req: Request): Promise<{ id: string }> {
  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'Missing Authorization header');

  const { data, error } = await adminClient().auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'Invalid or expired session');

  return { id: data.user.id };
}

export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export function errorResponse(err: unknown): Response {
  if (err instanceof HttpError) return json({ error: err.message }, err.status);
  console.error('Unhandled edge function error', err);
  return json({ error: 'Something went wrong' }, 500);
}
