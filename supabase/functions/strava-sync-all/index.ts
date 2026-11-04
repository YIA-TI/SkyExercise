// supabase/functions/strava-sync-all/index.ts
// Sinkron semua atlet yang terhubung Strava — dipicu periodik oleh pg_cron (lihat
// migrasi strava_cron_sync), sampai webhook push subscription bisa dipakai (app
// masih menunggu review Strava). Inkremental: cuma tarik aktivitas sejak `after`
// (default 6 jam terakhir) supaya tidak backfill penuh tiap kali jalan.
// Dilindungi header x-cron-secret, diverifikasi via RPC verify_strava_cron_secret()
// terhadap nilai di Vault (bukan Deno.env — jadi tak ada secret statis yang perlu
// disimpan/di-rotate manual di sisi Edge Function).
import { admin, corsHeaders, json, syncAthleteActivities } from '../_shared/strava.ts'

const DEFAULT_LOOKBACK_SEC = 6 * 3600
const PACE_MS = 1500 // jeda antar atlet — jaga batas rate Strava (default 100 req / 15 menit)
const BUDGET_MS = 110_000 // batas waktu satu putaran; sisanya diproses putaran berikutnya

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const db = admin()
  const secret = req.headers.get('x-cron-secret') ?? ''
  const { data: verified, error: verifyErr } = await db.rpc('verify_strava_cron_secret', { p_secret: secret })
  if (verifyErr || !verified) return json({ error: 'unauthorized' }, 401)

  try {
    const { data: creds, error } = await db.from('strava_credentials').select('athlete_id')
    if (error) throw error

    const after = Math.floor(Date.now() / 1000) - DEFAULT_LOOKBACK_SEC
    const results = []
    const startedAt = Date.now()
    // Putar urutan tiap jalan supaya atlet di ujung daftar tak selalu yang terlewat bila budget habis.
    const queue = [...(creds ?? [])].sort(() => Math.random() - 0.5)
    for (const c of queue) {
      if (Date.now() - startedAt > BUDGET_MS) break
      try {
        const r = await syncAthleteActivities(db, c.athlete_id, after)
        results.push({ athlete_id: c.athlete_id, ...r })
      } catch (e) {
        console.error(`[strava-sync-all] gagal athlete_id=${c.athlete_id}:`, e)
        results.push({ athlete_id: c.athlete_id, error: e instanceof Error ? e.message : String(e) })
      }
      await new Promise((r) => setTimeout(r, PACE_MS))
    }

    console.log(`[strava-sync-all] selesai: ${results.length} atlet diproses`)
    return json({ athletes: results.length, results })
  } catch (e) {
    console.error('[strava-sync-all] error:', e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
