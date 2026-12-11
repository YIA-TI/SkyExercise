// supabase/functions/reset-member-password/index.ts
// Admin mereset password seorang anggota (akun yang dibuat admin atau lama) —
// generate password baru, langsung aktif, password lama berhenti berlaku seketika.
// Hanya boleh dipanggil oleh admin (pola sama seperti create-member/strava-disconnect).
import { admin, corsHeaders, json } from '../_shared/strava.ts'

function randomInt(max: number) {
  const bytes = new Uint8Array(1)
  crypto.getRandomValues(bytes)
  return bytes[0] % max
}

function randomChar(set: string) {
  return set[randomInt(set.length)]
}

function generatePassword(length = 12) {
  const LOWER = 'abcdefghijkmnpqrstuvwxyz'
  const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const DIGITS = '23456789'
  const SYMBOLS = '!@#$%&*'
  const ALL = LOWER + UPPER + DIGITS + SYMBOLS

  const chars = [randomChar(LOWER), randomChar(UPPER), randomChar(DIGITS), randomChar(SYMBOLS)]
  while (chars.length < length) chars.push(randomChar(ALL))

  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const db = admin()

    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: caller, error: callerErr } = await db.auth.getUser(jwt)
    if (callerErr || !caller.user) return json({ error: 'Tidak terautentikasi' }, 401)

    const { data: adminRow } = await db.from('admins').select('id').eq('id', caller.user.id).maybeSingle()
    if (!adminRow) return json({ error: 'Hanya admin yang boleh mereset password anggota' }, 403)

    const { athlete_id } = await req.json()
    if (!athlete_id) return json({ error: 'Parameter `athlete_id` wajib' }, 400)

    const { data: athlete, error: athErr } = await db
      .from('athletes').select('user_id').eq('athlete_id', athlete_id).maybeSingle()
    if (athErr) throw new Error(athErr.message)
    if (!athlete?.user_id) return json({ error: 'Anggota ini tidak punya akun login untuk direset' }, 400)

    const password = generatePassword()
    const { data: updated, error: updErr } = await db.auth.admin.updateUserById(athlete.user_id, { password })
    if (updErr) return json({ error: updErr.message }, 400)

    return json({ email: updated.user?.email ?? null, password })
  } catch (e) {
    console.error('[reset-member-password] error:', e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
