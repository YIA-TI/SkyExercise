// src/lib/activityFile.js
// Parse file aktivitas (.gpx/.tcx/.fit) di browser → ringkasan siap kirim ke
// RPC submit_manual_activity. Dipakai oleh ManualActivityModal.vue.
import FitParser from 'fit-file-parser'

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000
  const toRad = (d) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// GPX tak menyimpan jarak/durasi total secara eksplisit — dihitung dari
// titik-titik <trkpt> (jarak via Haversine berurutan, durasi dari time pertama/terakhir).
function parseGpx(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new Error('File GPX tidak valid')

  const points = Array.from(doc.getElementsByTagName('trkpt'))
  if (points.length < 2) throw new Error('File GPX tidak punya cukup titik GPS')

  let distanceMeters = 0
  let prev = null
  for (const pt of points) {
    const lat = parseFloat(pt.getAttribute('lat'))
    const lon = parseFloat(pt.getAttribute('lon'))
    if (prev) distanceMeters += haversineMeters(prev.lat, prev.lon, lat, lon)
    prev = { lat, lon }
  }

  const times = points
    .map((pt) => pt.getElementsByTagName('time')[0]?.textContent)
    .filter(Boolean)
    .map((t) => new Date(t))
  if (times.length < 2) throw new Error('File GPX tidak punya info waktu yang valid')

  const elapsedTimeSec = Math.round((times[times.length - 1] - times[0]) / 1000)
  if (elapsedTimeSec <= 0) throw new Error('File GPX tidak punya durasi yang valid')

  return {
    sportGuess: 'run',
    name: doc.getElementsByTagName('name')[0]?.textContent || null,
    startDate: times[0],
    distanceMeters: Math.round(distanceMeters),
    movingTimeSec: elapsedTimeSec,
    elapsedTimeSec,
  }
}

function parseTcx(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new Error('File TCX tidak valid')

  const laps = Array.from(doc.getElementsByTagName('Lap'))
  if (laps.length === 0) throw new Error('File TCX tidak punya data lap')

  let distanceMeters = 0
  let totalTimeSec = 0
  for (const lap of laps) {
    distanceMeters += parseFloat(lap.getElementsByTagName('DistanceMeters')[0]?.textContent || '0')
    totalTimeSec += parseFloat(lap.getElementsByTagName('TotalTimeSeconds')[0]?.textContent || '0')
  }
  totalTimeSec = Math.round(totalTimeSec)
  if (totalTimeSec <= 0) throw new Error('File TCX tidak punya durasi yang valid')

  const activity = doc.getElementsByTagName('Activity')[0]
  const sport = activity?.getAttribute('Sport') || ''
  const startTimeStr = laps[0].getAttribute('StartTime')

  return {
    sportGuess: sport.toLowerCase() === 'running' ? 'run' : 'gym',
    name: activity?.getElementsByTagName('Id')[0]?.textContent || null,
    startDate: startTimeStr ? new Date(startTimeStr) : new Date(),
    distanceMeters: Math.round(distanceMeters),
    movingTimeSec: totalTimeSec,
    elapsedTimeSec: totalTimeSec,
  }
}

async function parseFit(buffer) {
  const parser = new FitParser({ force: true })
  let data
  try {
    data = await parser.parseAsync(buffer)
  } catch {
    throw new Error('File FIT gagal dibaca')
  }

  const session = data.sessions?.[0] ?? data.activity?.sessions?.[0]
  if (!session) throw new Error('File FIT tidak punya data session')

  const movingTimeSec = Math.round(session.total_timer_time ?? session.total_elapsed_time ?? 0)
  if (movingTimeSec <= 0) throw new Error('File FIT tidak punya durasi yang valid')

  const sport = (session.sport || '').toLowerCase()
  return {
    sportGuess: sport.includes('run') ? 'run' : 'gym',
    name: null,
    startDate: session.start_time ? new Date(session.start_time) : new Date(),
    distanceMeters: Math.round(session.total_distance ?? 0),
    movingTimeSec,
    elapsedTimeSec: Math.round(session.total_elapsed_time ?? movingTimeSec),
  }
}

export async function parseActivityFile(file) {
  const ext = file.name.split('.').pop()?.toLowerCase()
  if (ext === 'gpx') return parseGpx(await file.text())
  if (ext === 'tcx') return parseTcx(await file.text())
  if (ext === 'fit') return parseFit(await file.arrayBuffer())
  throw new Error('Format file tidak didukung — gunakan .gpx, .tcx, atau .fit')
}
