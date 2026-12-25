/**
 * Client-facing re-export of the canonical money formatter.
 *
 * It lives under `supabase/functions/_shared` for the same reason `payout.ts`
 * does: the `notify` Edge Function prints amounts too, and it used to do it
 * with a shekel-only formatter of its own, so a dollar group was told its pot
 * in ₪. Two formatters is how one figure ends up printed two ways.
 */
export * from '../../supabase/functions/_shared/currency';
