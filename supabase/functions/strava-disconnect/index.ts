// supabase/functions/strava-disconnect/index.ts
// Putuskan koneksi Strava: deauthorize di Strava lalu hapus kredensial.
// Profil (athletes) dibiarkan agar histori aktivitas tetap ada; hubungkan ulang = OAuth lagi.
// Hanya boleh dipanggil atlet pemilik akun itu sendiri atau admin.
import { admin, corsHeaders, ensureValidToken, json } from '../_shared/strava.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const db = admin()

    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: caller, error: callerErr } = await db.auth.getUser(jwt)
    if (callerErr || !caller.user) return json({ error: 'Tidak terautentikasi' }, 401)

    const { athlete_id } = await req.json()
    if (!athlete_id) return json({ error: 'Parameter `athlete_id` wajib' }, 400)

    const { data: adminRow } = await db.from('admins').select('id').eq('id', caller.user.id).maybeSingle()
    if (!adminRow) {
      const { data: own } = await db.from('athletes').select('athlete_id')
        .eq('athlete_id', athlete_id).eq('user_id', caller.user.id).maybeSingle()
      if (!own) return json({ error: 'Tidak boleh memutus koneksi atlet lain' }, 403)
    }

    const { data: cred } = await db.from('strava_credentials').select('athlete_id')
      .eq('athlete_id', athlete_id).maybeSingle()
    if (!cred) return json({ ok: true, wasConnected: false, deauthorized: false })

    // Deauthorize di Strava — ini yang membebaskan slot kuota.
    let deauthorized = false
    let accessToken: string | undefined
    try {
      accessToken = await ensureValidToken(db, athlete_id)
    } catch (_) {
      // token invalid (mis. sudah dicabut dari Strava) — tetap lanjut hapus kredensial lokal
    }
    if (accessToken) {
      const res = await fetch('https://www.strava.com/oauth/deauthorize', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      // Gangguan sementara (rate limit / server Strava): simpan kredensial supaya bisa dicoba lagi.
      if (res.status === 429 || res.status >= 500) {
        return json({ error: `Strava sedang tidak bisa dihubungi (${res.status}), coba lagi nanti` }, 502)
      }
      deauthorized = res.ok
    }

    const { error } = await db.from('strava_credentials').delete().eq('athlete_id', athlete_id)
    if (error) throw new Error(error.message)
    return json({ ok: true, wasConnected: true, deauthorized })
  } catch (e) {
    console.error('[strava-disconnect] error:', e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
