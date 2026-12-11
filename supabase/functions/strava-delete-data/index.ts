// supabase/functions/strava-delete-data/index.ts
// Hapus SEMUA data seorang atlet (permintaan penghapusan dari peserta): cabut akses di
// Strava (batal bila Strava tak bisa dihubungi), lalu hapus file unggahan (sertifikat & file
// aktivitas), aktivitas, progres, klaim quest, achievement, kredensial, event webhook, profil,
// dan akun auth-nya. Hanya boleh dipanggil admin.
import { admin, corsHeaders, deauthorizeAthlete, json } from '../_shared/strava.ts'

// Bucket privat berisi unggahan peserta; file disimpan di folder `<user_id>/`.
const UPLOAD_BUCKETS = ['sertifikat', 'aktivitas-manual']

async function removeUserFiles(db: ReturnType<typeof admin>, bucket: string, userId: string) {
  // list() dibatasi per halaman — ulangi sampai folder kosong (batas aman 100 putaran).
  for (let i = 0; i < 100; i++) {
    const { data: files, error } = await db.storage.from(bucket).list(userId, { limit: 100 })
    if (error) throw new Error(`Gagal membaca file ${bucket}: ${error.message}`)
    if (!files?.length) return
    const { data: removed, error: rmErr } = await db.storage.from(bucket)
      .remove(files.map((f) => `${userId}/${f.name}`))
    if (rmErr) throw new Error(`Gagal menghapus file ${bucket}: ${rmErr.message}`)
    if (!removed?.length) break
  }
  throw new Error(`Sebagian file di ${bucket} tidak terhapus`)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const db = admin()

    // Otorisasi: pemanggil harus admin (baris di tabel `admins`, id = auth uid).
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: caller, error: callerErr } = await db.auth.getUser(jwt)
    if (callerErr || !caller.user) return json({ error: 'Tidak terautentikasi' }, 401)
    const { data: adminRow } = await db.from('admins').select('id').eq('id', caller.user.id).maybeSingle()
    if (!adminRow) return json({ error: 'Hanya admin yang boleh menghapus data atlet' }, 403)

    const { athlete_id } = await req.json()
    if (!athlete_id) return json({ error: 'Parameter `athlete_id` wajib' }, 400)

    // Cabut akses di Strava dulu; kalau Strava sedang tidak bisa dihubungi, ini melempar
    // error dan TIDAK ada data yang dihapus.
    const result = await deauthorizeAthlete(db, athlete_id)

    const { data: athlete, error: athleteErr } = await db
      .from('athletes').select('user_id').eq('athlete_id', athlete_id).maybeSingle()
    if (athleteErr) throw new Error(athleteErr.message)

    // File unggahan dulu: Supabase menolak menghapus akun auth yang masih punya file, dan
    // kalau gagal di sini baris `athletes` (sumber user_id) masih ada untuk dicoba lagi.
    if (athlete?.user_id) {
      for (const bucket of UPLOAD_BUCKETS) await removeUserFiles(db, bucket, athlete.user_id)
    }

    // Urutan: tabel anak dulu, baru `athletes`.
    const steps: Array<[string, string]> = [
      ['activities', 'athlete_id'],
      ['quest_claims', 'athlete_id'],
      ['athlete_achievements', 'athlete_id'],
      ['athlete_progress', 'athlete_id'],
      ['strava_credentials', 'athlete_id'],
      ['webhook_events', 'owner_id'],
      ['athletes', 'athlete_id'],
    ]
    for (const [table, col] of steps) {
      const { error } = await db.from(table).delete().eq(col, athlete_id)
      if (error) throw new Error(`Gagal menghapus ${table}: ${error.message}`)
    }

    if (athlete?.user_id) {
      const { error } = await db.auth.admin.deleteUser(athlete.user_id)
      if (error) throw new Error(`Gagal menghapus akun auth: ${error.message}`)
    }

    return json({ ok: true, ...result })
  } catch (e) {
    console.error('[strava-delete-data] error:', e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
