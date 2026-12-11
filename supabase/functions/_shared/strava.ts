// supabase/functions/_shared/strava.ts
// Util bersama untuk semua Edge Function Strava: CORS, client admin,
// tukar/refresh token, dan penjamin token valid (lazy refresh + rotasi).
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

// Client service-role (bypass RLS) — hanya hidup di server Edge Function.
export function admin(): SupabaseClient {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  )
}

const CLIENT_ID = Deno.env.get('STRAVA_CLIENT_ID')!
const CLIENT_SECRET = Deno.env.get('STRAVA_CLIENT_SECRET')!
const TOKEN_URL = 'https://www.strava.com/oauth/token'

// Scope yang diminta saat otorisasi (disimpan sebagai catatan; token exchange tak mengembalikannya).
export const REQUESTED_SCOPE = 'read,activity:read'

export async function exchangeCode(code: string) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      code,
      grant_type: 'authorization_code',
    }),
  })
  if (!res.ok) throw new Error(`Strava token exchange gagal: ${res.status} ${await res.text()}`)
  return await res.json() // { access_token, refresh_token, expires_at, athlete, ... }
}

export async function refreshToken(refresh_token: string) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      refresh_token,
      grant_type: 'refresh_token',
    }),
  })
  if (!res.ok) throw new Error(`Strava token refresh gagal: ${res.status} ${await res.text()}`)
  return await res.json() // { access_token, refresh_token, expires_at }
}

// Kembalikan access_token yang pasti valid untuk seorang atlet.
// Refresh + simpan (termasuk refresh_token baru yang berotasi) bila hampir kedaluwarsa.
export async function ensureValidToken(db: SupabaseClient, athleteId: number): Promise<string> {
  const { data, error } = await db
    .from('strava_credentials')
    .select('*')
    .eq('athlete_id', athleteId)
    .single()
  if (error || !data) throw new Error(`Kredensial tak ditemukan untuk atlet ${athleteId}`)

  const now = Math.floor(Date.now() / 1000)
  const expiresAt = Math.floor(new Date(data.expires_at).getTime() / 1000)
  if (expiresAt > now + 600) return data.access_token // masih valid > 10 menit

  const t = await refreshToken(data.refresh_token)
  await db
    .from('strava_credentials')
    .update({
      access_token: t.access_token,
      refresh_token: t.refresh_token, // simpan yang baru — refresh_token berotasi
      expires_at: new Date(t.expires_at * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('athlete_id', athleteId)
  return t.access_token
}

// Cabut otorisasi atlet di Strava (membebaskan slot kuota). Gangguan sementara
// (rate limit, server/jaringan Strava) MELEMPAR error supaya pemanggil tidak menghapus
// kredensial dan bisa dicoba lagi. Token yang memang sudah tak valid dianggap selesai.
export async function deauthorizeAthlete(
  db: SupabaseClient,
  athleteId: number,
): Promise<{ wasConnected: boolean; deauthorized: boolean }> {
  const { data: cred, error } = await db
    .from('strava_credentials').select('athlete_id').eq('athlete_id', athleteId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!cred) return { wasConnected: false, deauthorized: false }

  let accessToken: string
  try {
    accessToken = await ensureValidToken(db, athleteId)
  } catch (e) {
    // 400/401 saat refresh = akses sudah dicabut; selain itu anggap gangguan sementara.
    if (/refresh gagal: (400|401)/.test(String(e))) return { wasConnected: true, deauthorized: false }
    throw new Error('Strava sedang tidak bisa dihubungi, coba lagi nanti')
  }

  const res = await fetch('https://www.strava.com/oauth/deauthorize', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (res.status === 429 || res.status >= 500) {
    throw new Error(`Strava sedang tidak bisa dihubungi (${res.status}), coba lagi nanti`)
  }
  return { wasConnected: true, deauthorized: res.ok }
}

// Sport type yang dipantau (lari + gym). Aktivitas lain diabaikan.
export const TRACKED_SPORTS = [
  'Run', 'TrailRun', 'VirtualRun',
  'WeightTraining', 'Workout', 'Crossfit',
]

const BACKFILL_DAYS = 90 // jendela sinkron penuh pertama kali / manual
const PER_PAGE = 100
const MAX_PAGES = 10 // batas aman: hingga 1000 aktivitas per sinkron, cukup utk riwayat penuh

// Sinkron riwayat aktivitas seorang atlet dari Strava (paginasi), filter lari/gym,
// upsert ke `activities`. Dipakai oleh strava-sync (on-demand, satu atlet) dan
// strava-sync-all (cron, semua atlet — biasanya dgn `after` supaya inkremental/hemat).
export async function syncAthleteActivities(
  db: SupabaseClient,
  athleteId: number,
  after?: number,
): Promise<{ synced: number; seen: number; pages: number }> {
  const token = await ensureValidToken(db, athleteId)

  // Data minimisation: a full sync (no `after`) only reaches back BACKFILL_DAYS, not the whole history.
  const since = after ?? Math.floor(Date.now() / 1000) - BACKFILL_DAYS * 86400

  let totalSynced = 0
  let totalSeen = 0
  let page = 1

  while (page <= MAX_PAGES) {
    const params = new URLSearchParams({ per_page: String(PER_PAGE), page: String(page) })
    params.set('after', String(since)) // epoch detik

    const res = await fetch(
      `https://www.strava.com/api/v3/athlete/activities?${params.toString()}`,
      { headers: { Authorization: `Bearer ${token}` } },
    )
    if (!res.ok) {
      const body = await res.text()
      throw new Error(`Strava activities gagal: ${res.status} ${body}`)
    }

    const acts = (await res.json()) as Array<Record<string, unknown>>
    if (!acts.length) break // habis, tak ada halaman berikutnya
    totalSeen += acts.length

    const rows = acts
      .filter((a) => TRACKED_SPORTS.includes((a.sport_type ?? a.type) as string))
      .map((a) => ({ ...toActivityRow(a), athlete_id: athleteId }))

    if (rows.length) {
      const { error: upErr } = await db.from('activities').upsert(rows, { onConflict: 'activity_id' })
      if (upErr) throw new Error(`upsert gagal: ${upErr.message}`)
      totalSynced += rows.length
    }

    if (acts.length < PER_PAGE) break // halaman terakhir
    page += 1
  }

  return { synced: totalSynced, seen: totalSeen, pages: page }
}

// Bentuk baris `activities` dari objek aktivitas Strava (summary/detailed).
export function toActivityRow(act: Record<string, unknown>) {
  return {
    activity_id: act.id,
    athlete_id: (act.athlete as { id: number })?.id ?? act.athlete_id,
    name: act.name ?? null,
    sport_type: act.sport_type ?? act.type,
    start_date: act.start_date,
    distance: act.distance ?? null,
    moving_time: act.moving_time ?? null,
    elapsed_time: act.elapsed_time ?? null,
    average_speed: act.average_speed ?? null,
    total_elevation: act.total_elevation_gain ?? null,
    average_heartrate: act.average_heartrate ?? null,
    max_heartrate: act.max_heartrate ?? null,
    suffer_score: act.suffer_score ?? null,
    calories: act.calories ?? null, // hanya ada di detailed activity (jalur webhook)
    fetched_at: new Date().toISOString(),
  }
}
