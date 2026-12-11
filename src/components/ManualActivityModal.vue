<template>
<div class="ma-modal-backdrop" @click.self="closeManualActivityModal">
  <div class="ma-modal mui-card" role="dialog" aria-modal="true" aria-labelledby="ma-modal-title">
    <button class="ma-modal-close" type="button" aria-label="Close" @click="closeManualActivityModal">✕</button>
    <p id="ma-modal-title" class="ma-modal-title">Upload Activity</p>
    <p class="ma-modal-sub">
      No Strava connection? Add a run or gym session from a .gpx, .tcx, or .fit file exported by your watch or app.
    </p>

    <form class="gp-form" @submit.prevent="handleSubmit">
      <label class="rg-upload" :class="{ 'has-file': file }" for="ma-file">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
        <span>{{ file ? file.name : 'Choose file (.gpx, .tcx, .fit)' }}</span>
      </label>
      <input id="ma-file" type="file" class="rg-file-input" accept=".gpx,.tcx,.fit" @change="onFileChange" />

      <p v-if="parseError" class="gp-error">{{ parseError }}</p>

      <template v-if="parsed">
        <label class="gp-label">Type</label>
        <div class="ma-toggle">
          <button type="button" class="ma-toggle-btn" :class="{ 'is-active': sport === 'run' }" @click="sport = 'run'">Run</button>
          <button type="button" class="ma-toggle-btn" :class="{ 'is-active': sport === 'gym' }" @click="sport = 'gym'">Gym</button>
        </div>

        <label class="gp-label">Name</label>
        <div class="gp-readonly">{{ name }}</div>

        <label class="gp-label">Date &amp; time</label>
        <div class="gp-readonly">{{ formattedDate }}</div>

        <label v-if="sport === 'run'" class="gp-label">Distance (km)</label>
        <div v-if="sport === 'run'" class="gp-readonly">{{ distanceKm }} km</div>

        <label class="gp-label">Duration (minutes)</label>
        <div class="gp-readonly">{{ durationMin }} min</div>
        <p class="ma-lock-note">Name, date, distance and duration come straight from the file and can't be edited, so activity data stays trustworthy.</p>
      </template>

      <p v-if="errorMsg" class="gp-error">{{ errorMsg }}</p>

      <button class="gp-submit" type="submit" :disabled="!canSubmit">
        <svg v-if="saving" class="spin-icon is-spinning" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
        {{ saving ? 'Saving…' : 'Save Activity' }}
      </button>
    </form>
  </div>
</div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { closeManualActivityModal, notifyManualActivityUploaded } from '../store/manualActivityModal.js'
import { parseActivityFile } from '../lib/activityFile.js'
import { uploadManualActivity } from '../services/manualActivity.js'
import { showToast } from '../store/toast.js'

const file = ref(null)
const parsed = ref(null)
const parseError = ref('')

const sport = ref('run')
const name = ref('')
const dateStr = ref('')
const distanceKm = ref(null)
const durationMin = ref(null)

// Date (local) -> "YYYY-MM-DDTHH:mm" — dipakai internal utk bentuk ISO saat submit,
// field tanggalnya sendiri sekarang cuma ditampilkan (read-only), bukan diedit.
function toDateTimeLocal(date) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const formattedDate = computed(() => {
  if (!dateStr.value) return '—'
  return new Date(dateStr.value).toLocaleString('en-US', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
})

async function onFileChange(e) {
  file.value = e.target.files?.[0] ?? null
  parsed.value = null
  parseError.value = ''
  if (!file.value) return

  try {
    const p = await parseActivityFile(file.value)
    parsed.value = p
    sport.value = p.sportGuess
    name.value = p.name || (p.sportGuess === 'run' ? 'Run' : 'Workout')
    dateStr.value = toDateTimeLocal(p.startDate)
    distanceKm.value = p.distanceMeters ? +(p.distanceMeters / 1000).toFixed(2) : null
    durationMin.value = Math.max(1, Math.round(p.movingTimeSec / 60))
  } catch (err) {
    parseError.value = err?.message || 'Failed to read file'
  }
}

const saving = ref(false)
const errorMsg = ref('')

const canSubmit = computed(() =>
  !!parsed.value &&
  !parseError.value &&
  name.value.trim().length > 0 &&
  !!dateStr.value &&
  Number(durationMin.value) > 0 &&
  (sport.value !== 'run' || Number(distanceKm.value) > 0) &&
  !saving.value,
)

async function handleSubmit() {
  if (!canSubmit.value) return
  errorMsg.value = ''
  saving.value = true
  try {
    const movingTimeSec = Math.round(durationMin.value * 60)
    await uploadManualActivity({
      file: file.value,
      sportType: sport.value === 'run' ? 'Run' : 'Workout',
      name: name.value.trim(),
      startDate: new Date(dateStr.value).toISOString(),
      distanceMeters: sport.value === 'run' ? Math.round(distanceKm.value * 1000) : 0,
      movingTimeSec,
      elapsedTimeSec: Math.max(movingTimeSec, Math.round(parsed.value.elapsedTimeSec || 0)),
    })
    showToast('Activity saved!')
    notifyManualActivityUploaded()
    closeManualActivityModal()
  } catch (e) {
    errorMsg.value = 'Failed to save: ' + (e?.message || e)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
@import '../assets/mobile-ui.css';

.ma-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(15, 23, 42, 0.45);
  backdrop-filter: blur(4px);
}

.ma-modal {
  position: relative;
  width: 100%;
  max-width: 380px;
  max-height: 90vh;
  overflow-y: auto;
}

.ma-modal-close {
  position: absolute;
  top: 14px;
  right: 14px;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  border: none;
  cursor: pointer;
  display: grid;
  place-content: center;
  color: rgba(15, 23, 42, 0.65);
  background: rgba(15, 23, 42, 0.06);
  font-size: 14px;
}
.ma-modal-close:hover { background: rgba(15, 23, 42, 0.1); }

.ma-modal-title {
  margin: 0 0 6px;
  font-family: "Barlow", system-ui, sans-serif;
  font-size: 19px;
  font-weight: 700;
  color: #0f172a;
}

.ma-modal-sub {
  margin: 0 0 18px;
  font-size: 12.5px;
  color: rgba(15, 23, 42, 0.6);
}

.gp-form { display: flex; flex-direction: column; }

.gp-label {
  display: block;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: -0.2px;
  color: #0f172a;
}
.gp-label:not(:first-child) { margin-top: 18px; }

.gp-input-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 14px;
  border-radius: 14px;
  background: rgba(37, 99, 235, 0.05);
  border: 1.5px solid rgba(37, 99, 235, 0.14);
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}
.gp-input-wrap:focus-within {
  background: rgba(37, 99, 235, 0.08);
  border-color: #2563eb;
  box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.15);
}

.gp-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  padding: 14px 0;
  font-family: inherit;
  font-size: 15px;
  color: #0f172a;
}
.gp-input::placeholder { color: rgba(15, 23, 42, 0.35); }

.gp-readonly {
  padding: 14px;
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.04);
  border: 1.5px solid rgba(15, 23, 42, 0.08);
  font-size: 15px;
  color: #0f172a;
}

.ma-lock-note {
  margin: 10px 2px 0;
  font-size: 11.5px;
  line-height: 1.4;
  color: rgba(15, 23, 42, 0.45);
}

/* Upload file — input asli disembunyikan, label di-stilkan sebagai tombol (sama pola dengan RegisterScreen). */
.rg-file-input {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
}

.rg-upload {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px;
  border-radius: 14px;
  background: rgba(37, 99, 235, 0.05);
  border: 1.5px dashed rgba(37, 99, 235, 0.3);
  color: rgba(15, 23, 42, 0.55);
  font-size: 13.5px;
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease, color 0.2s ease;
}
.rg-upload:hover { background: rgba(37, 99, 235, 0.08); border-color: #2563eb; }
.rg-upload.has-file {
  border-style: solid;
  border-color: #2563eb;
  background: rgba(37, 99, 235, 0.06);
  color: #0f172a;
  font-weight: 600;
}

.ma-toggle {
  display: flex;
  gap: 8px;
  padding: 4px;
  border-radius: 14px;
  background: rgba(37, 99, 235, 0.05);
  border: 1.5px solid rgba(37, 99, 235, 0.14);
}
.ma-toggle-btn {
  flex: 1;
  border: none;
  cursor: pointer;
  padding: 10px;
  border-radius: 10px;
  background: transparent;
  color: rgba(15, 23, 42, 0.55);
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 700;
}
.ma-toggle-btn.is-active {
  background: #2563eb;
  color: #ffffff;
}

.gp-error {
  margin: 8px 2px 0;
  font-size: 12px;
  color: #dc2626;
}

.gp-submit {
  margin-top: 24px;
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: none;
  cursor: pointer;
  padding: 15px;
  border-radius: 16px;
  color: #ffffff;
  font-family: inherit;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.2px;
  background: linear-gradient(45deg, #2563eb 0%, #3b82f6 100%);
  box-shadow: 0 16px 32px -16px rgba(37, 99, 235, 0.5);
  transition: all 0.2s ease-in-out;
}
.gp-submit:hover:not(:disabled) { transform: scale(1.01); }
.gp-submit:active:not(:disabled) { transform: scale(0.98); }
.gp-submit:disabled { opacity: 0.45; cursor: not-allowed; }
</style>
