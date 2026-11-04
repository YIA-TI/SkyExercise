// src/lib/features.js
// Feature flags (build-time, via Vite env).
//
// LEADERBOARD_SHARING — show members' names/photos/totals to OTHER members (opt-in
// leaderboard). Off by default: Strava's API Agreement only allows a user's data to be
// shown to that user, so by default members only see their OWN position. Turning it on
// also requires re-granting execute on member_leaderboard() in the database (see
// supabase/migrations/20261013130000_leaderboard_opt_in.sql).
export const LEADERBOARD_SHARING = import.meta.env.VITE_LEADERBOARD_SHARING === 'true'
