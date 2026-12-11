// src/services/manualActivity.js
import { supabase } from '../lib/supabase.js'

// Upload file aktivitas mentah ke bucket privat 'aktivitas-manual' (folder =
// user_id, dijaga RLS — lihat migration manual_activity_upload.sql), lalu
// simpan ringkasannya ke `activities` lewat RPC security-definer.
export async function uploadManualActivity({
  file,
  sportType,
  name,
  startDate,
  distanceMeters,
  movingTimeSec,
  elapsedTimeSec,
}) {
  const { data: { user }, error: userErr } = await supabase.auth.getUser()
  if (userErr) throw userErr
  if (!user) throw new Error('Sesi tidak ditemukan, silakan masuk ulang')

  const ext = file.name.split('.').pop()
  const path = `${user.id}/${Date.now()}.${ext}`
  const { error: upErr } = await supabase.storage.from('aktivitas-manual').upload(path, file)
  if (upErr) throw upErr

  const { data, error } = await supabase.rpc('submit_manual_activity', {
    p_sport_type: sportType,
    p_name: name,
    p_start_date: startDate,
    p_distance: distanceMeters,
    p_moving_time: movingTimeSec,
    p_elapsed_time: elapsedTimeSec,
    p_raw_file_path: path,
  })
  if (error) throw error
  return data
}
