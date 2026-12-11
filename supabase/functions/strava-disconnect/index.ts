// supabase/functions/strava-disconnect/index.ts
// Putuskan koneksi Strava: deauthorize di Strava lalu hapus kredensial.
// Profil (athletes) dibiarkan agar histori aktivitas tetap ada; hubungkan ulang = OAuth lagi.
// Hanya boleh dipanggil atlet pemilik akun itu sendiri atau admin.
import { admin, corsHeaders, deauthorizeAthlete, json } from '../_shared/strava.ts'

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

    const result = await deauthorizeAthlete(db, athlete_id)
    if (!result.wasConnected) return json({ ok: true, ...result })

    const { error } = await db.from('strava_credentials').delete().eq('athlete_id', athlete_id)
    if (error) throw new Error(error.message)
    return json({ ok: true, ...result })
  } catch (e) {
    console.error('[strava-disconnect] error:', e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
