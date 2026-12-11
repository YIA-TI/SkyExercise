// supabase/functions/create-member/index.ts
// Admin membuat akun anggota baru: email + password awal (tanpa Strava).
// Hanya boleh dipanggil oleh admin (dicek lewat JWT pemanggil, pola sama seperti
// strava-disconnect). Membuat user Supabase Auth + baris `athletes` dengan
// `athlete_id` dari `admin_athlete_id_seq` (negatif — tak pernah bentrok dengan
// id numerik Strava yang positif).
import { admin, corsHeaders, json } from '../_shared/strava.ts'

function randomInt(max: number) {
  const bytes = new Uint8Array(1)
  crypto.getRandomValues(bytes)
  return bytes[0] % max
}

function randomChar(set: string) {
  return set[randomInt(set.length)]
}

// Jamin minimal 1 huruf kecil, 1 huruf besar, 1 angka, 1 simbol — supaya lolos
// kebijakan kekuatan password Supabase Auth seketat apa pun (kalau diaktifkan),
// bukan cuma lolos kebanyakan kasus.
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
    if (!adminRow) return json({ error: 'Hanya admin yang boleh membuat akun anggota' }, 403)

    const { firstname, lastname, email } = await req.json()
    if (!firstname || !email) return json({ error: 'Parameter `firstname` dan `email` wajib' }, 400)

    const password = generatePassword()

    const { data: created, error: cErr } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { firstname, lastname: lastname ?? null },
    })
    if (cErr) return json({ error: cErr.message }, 400)
    const userId = created.user?.id
    if (!userId) throw new Error('Gagal membuat user Supabase untuk anggota')

    const { data: seq } = await db.rpc('nextval_admin_athlete_id')
    const athleteId = seq as number

    const { error: insErr } = await db.from('athletes').insert({
      athlete_id: athleteId,
      firstname,
      lastname: lastname ?? null,
      username: String(email).split('@')[0],
      user_id: userId,
      updated_at: new Date().toISOString(),
    })
    if (insErr) throw new Error(insErr.message)

    return json({ athlete_id: athleteId, email, password })
  } catch (e) {
    console.error('[create-member] error:', e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 500)
  }
})
