// src/lib/features.js
// Feature flags.
//
// LEADERBOARD_SHARING — show members' names/photos/totals to OTHER members. Used to be
// off by default: Strava's API Agreement only allowed a user's data to be shown to that
// user. Now that activity data comes from manual file upload (not Strava), that
// restriction no longer applies — every member is shown to every other member by
// default (see supabase/migrations/20261211130000_leaderboard_sharing_default_on.sql).
export const LEADERBOARD_SHARING = true
