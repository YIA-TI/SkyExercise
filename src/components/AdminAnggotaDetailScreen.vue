<template>
<div class="mui">
  <div class="mui-col mui-col--full">
    <header class="mui-header">
      <div class="h-left">
        <button class="ins-back" type="button" aria-label="Back" @click="kembali">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <div>
          <p class="mui-h-title">{{ member ? member.name : 'Member' }}</p>
          <p class="mui-h-sub" v-if="member">{{ member.peran }} · {{ member.spesialisasi }}</p>
        </div>
      </div>
      <span v-if="member" class="mui-tag" :class="member.aktif ? 'mui-tag--green' : 'mui-tag--gray'">{{ member.aktif ? 'Active' : 'Inactive' }}</span>
    </header>

    <div v-if="loading && !detail" class="ins-card">
      <div class="mui-skel mui-skel--circle" style="width: 64px; height: 64px; margin: 0 auto;"></div>
      <div class="mui-skel mui-skel--text" style="width: 50%; margin: 12px auto 0;"></div>
      <div class="mui-skel mui-skel--text" style="width: 35%; margin: 8px auto 0;"></div>
    </div>
    <template v-else-if="member">
      <!-- Filter tanggal — jadi dasar semua ringkasan & daftar di bawah -->
      <section class="mui-block">
        <h2 class="mui-section-title">Period</h2>
        <DateRangeFilter v-model:start="filterStart" v-model:end="filterEnd" />
      </section>

      <!-- Kartu spotlight: identitas + statistik + info, satu panel gelap -->
      <div class="ins-card">
        <span class="ins-card-status" :class="{ 'is-off': !member.aktif }">
          <span class="ins-card-status-dot"></span>
          {{ member.aktif ? 'On Duty' : 'Inactive' }}
        </span>

        <div class="ins-card-avatar-wrap">
          <img v-if="member.avatar" :src="member.avatar" class="ins-card-avatar-img" alt="" />
          <div v-else class="ins-card-avatar-fallback">{{ initials }}</div>
        </div>

        <p class="ins-card-name">
          {{ member.name }}
          <svg class="ins-verified" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="#fc4c02" aria-hidden="true">
            <path d="M12 2l2.4 2.2 3.2-.6.6 3.2L21 9l-1.8 2.8L21 15l-2.8 1.2-.6 3.2-3.2-.6L12 22l-2.4-2.2-3.2.6-.6-3.2L3 15l1.8-2.8L3 9l2.8-1.2.6-3.2 3.2.6L12 2z"/>
            <path d="M9 12l2 2 4-4" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </p>
        <p class="ins-card-role">{{ member.peran }} {{ member.spesialisasi }} · {{ member.city }}</p>

        <div class="ins-card-stats">
          <div v-for="q in quickStats" :key="q.label" class="ins-card-stat" :class="q.cls">
            <p class="ins-card-stat-value mui-mono">{{ q.value }}</p>
            <p class="ins-card-stat-label">{{ q.label }}</p>
          </div>
        </div>

        <div class="ins-card-tabs" role="tablist">
          <button
            v-for="t in cardTabs" :key="t.key" class="ins-card-tab" type="button" role="tab"
            :class="{ 'is-active': activeCardTab === t.key }" :aria-selected="activeCardTab === t.key"
            @click="activeCardTab = t.key"
          >{{ t.label }}</button>
        </div>

        <div class="ins-card-tab-content">
          <template v-if="activeCardTab === 'info'">
            <div
              v-for="info in infoDiri" :key="info.label"
              class="ins-card-linkrow"
              :class="{ 'is-clickable': info.clickable }"
              @click="info.clickable ? openCertificatePreview(member.certificatePath) : null"
            >
              <span class="ins-card-linkrow-label">{{ info.label }}</span>
              <span class="ins-card-linkrow-value" :class="{ 'ins-cert-link': info.clickable }">{{ info.value }}</span>
            </div>
          </template>
          <template v-else>
            <div class="ins-card-linkrow">
              <span class="ins-card-linkrow-label">Run/gym data is pulled directly from this athlete's Strava account.</span>
            </div>
          </template>
        </div>

        <template v-if="isStravaAthlete">
          <button class="ins-card-cta" type="button" :disabled="syncingStrava" @click="syncFromStrava()">
            <svg class="ins-sync-ic spin-icon" :class="{ 'is-spinning': syncingStrava }" xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="23 4 23 10 17 10"/>
              <polyline points="1 20 1 14 7 14"/>
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>
            </svg>
            {{ syncingStrava ? 'Fetching…' : 'Fetch from Strava' }}
          </button>
          <button class="ins-card-secondary" type="button" :disabled="disconnecting" @click="putuskanStrava()">
            {{ disconnecting ? 'Disconnecting…' : 'Disconnect Strava' }}
          </button>
        </template>
        <button class="ins-card-secondary" type="button" :disabled="resettingPassword" @click="resetPassword()">
          {{ resettingPassword ? 'Resetting…' : 'Reset Password' }}
        </button>
        <button class="ins-card-danger" type="button" :disabled="deleting" @click="hapusData()">
          {{ deleting ? 'Deleting…' : 'Delete all athlete data' }}
        </button>
      </div>

      <!-- Password baru hasil reset — ditampilkan sekali, admin salin & bagikan manual -->
      <div v-if="resetCredentials" class="an-add-backdrop" @mousedown="onBackdropMousedown" @click="onBackdropClick(() => (resetCredentials = null), $event)">
        <div class="an-add-card mui-card">
          <p class="an-add-title">Password reset</p>
          <p class="an-add-sub">Copy &amp; share the new password with the member — shown only once.</p>
          <div class="an-cred-row"><span>Email</span><strong>{{ resetCredentials.email }}</strong></div>
          <div class="an-cred-row">
            <span>New Password</span>
            <span class="an-cred-value">
              <strong class="mui-mono">{{ resetCredentials.password }}</strong>
              <button type="button" class="an-copy-btn" aria-label="Copy password" @click="copyPassword(resetCredentials.password)">
                <svg v-if="!passwordCopied" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                <svg v-else xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              </button>
            </span>
          </div>
          <button class="gp-submit" type="button" @click="resetCredentials = null">Done</button>
        </div>
      </div>

      <!-- Grafik jarak per sesi lari (dalam periode dipilih) -->
      <section class="mui-block">
        <h2 class="mui-section-title">Distance per Run Session</h2>
        <div class="mui-card">
          <div class="ins-chart">
            <div v-for="(h, i) in member.bars" :key="i" class="ins-chart-col">
              <span class="ins-chart-bar" :style="{ height: h + '%' }"></span>
              <span class="ins-chart-label">{{ member.barLabels[i] }}</span>
            </div>
            <p v-if="member.bars.length === 0" class="ins-act-empty">No run sessions in this period.</p>
          </div>
        </div>
      </section>

      <!-- Aktivitas + filter -->
      <section class="mui-block">
        <div class="ins-act-head">
          <h2 class="mui-section-title">Activities</h2>
          <span class="mui-tag mui-tag--gray">{{ filteredActivities.length }} activities</span>
        </div>

        <div class="ins-filter-row">
          <button
            v-for="f in filters"
            :key="f"
            class="ins-filter-chip"
            :class="{ 'is-active': activeFilter === f }"
            @click="activeFilter = f"
          >{{ f }}</button>
        </div>

        <div class="ins-act-list ins-act-list--scroll">
          <div v-for="(act, i) in filteredActivities" :key="i" class="ins-act-item">
            <span class="ins-act-ic" :class="act.type === 'Run' ? 'is-orange' : 'is-blue'" v-html="act.type === 'Run' ? icons.run : icons.gym"></span>
            <div class="ins-act-body">
              <p class="ins-act-name">{{ act.name }} <span v-if="act.source === 'manual'" class="ins-act-manual-tag">Manual</span></p>
              <p class="ins-act-meta">{{ act.meta }}</p>
            </div>
            <span class="ins-act-date mui-mono">{{ act.date }}</span>
          </div>
          <p v-if="filteredActivities.length === 0 && syncingStrava" class="ins-act-empty">Fetching data from Strava…</p>
          <p v-else-if="filteredActivities.length === 0" class="ins-act-empty">No activities for this filter.</p>
        </div>
      </section>
    </template>

    <p v-else class="ins-notfound">Member data not found.</p>
  </div>
</div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAdminParticipantDetail } from '../composables/useAdminData.js'
import { syncParticipantStrava, disconnectParticipantStrava, deleteParticipantData, resetMemberPassword } from '../services/admin.js'
import { showToast } from '../store/toast.js'
import { calcBmi, bmiCategory, daysAgoDateStr, toDateStr } from '../lib/normalize.js'
import { openCertificatePreview } from '../store/certificatePreviewModal.js'
import DateRangeFilter from './DateRangeFilter.vue'

const route = useRoute()
const router = useRouter()

const athleteId = computed(() => Number(route.params.id))
// athlete_id dari Strava selalu positif; anggota dibuat-admin pakai urutan negatif
// (lihat admin_athlete_id_seq) — jadi tak pernah punya kredensial Strava utk disinkron.
const isStravaAthlete = computed(() => athleteId.value > 0)
const filterStart = ref(daysAgoDateStr(30))
const filterEnd = ref(toDateStr(new Date()))
const { detail, loading, refresh: refreshDetail } = useAdminParticipantDetail(athleteId, { start: filterStart, end: filterEnd })

const cardTabs = computed(() =>
  isStravaAthlete.value
    ? [{ key: 'info', label: 'Info' }, { key: 'strava', label: 'Strava' }]
    : [{ key: 'info', label: 'Info' }],
)
const activeCardTab = ref('info')

// Tarik langsung dari Strava (Edge Function `strava-sync`) kalau data lokal kosong —
// dicoba sekali per kunjungan atlet, supaya klik "lihat anggota" langsung menampilkan
// data lengkap meski belum pernah/lagi tersinkron. Tombol manual tetap ada di UI.
const syncingStrava = ref(false)
const autoSyncAttempted = ref(false)
watch(athleteId, () => {
  autoSyncAttempted.value = false
  activeCardTab.value = 'info'
})

async function syncFromStrava() {
  if (syncingStrava.value) return
  syncingStrava.value = true
  try {
    await syncParticipantStrava(athleteId.value)
    await refreshDetail()
    showToast('Data fetched from Strava successfully')
  } catch (e) {
    showToast(e?.message || 'Failed to fetch data from Strava — make sure the athlete is connected', 'error')
  } finally {
    syncingStrava.value = false
  }
}

// Putuskan koneksi Strava saja (bebaskan slot kuota) — riwayat latihan & akun tetap ada.
const disconnecting = ref(false)
async function putuskanStrava() {
  if (disconnecting.value) return
  const nama = member.value?.name || 'this athlete'
  if (!window.confirm(`Disconnect Strava for ${nama}? Their history is kept, but new activities will stop syncing until they connect again.`)) return
  disconnecting.value = true
  try {
    const res = await disconnectParticipantStrava(athleteId.value)
    if (!res.wasConnected) showToast('This athlete is not connected to Strava')
    else if (res.deauthorized) showToast('Strava disconnected')
    else showToast('Removed from Almira, but Strava did not confirm — check the connected count in Strava', 'error')
  } catch (e) {
    showToast(e?.message || 'Failed to disconnect Strava', 'error')
  } finally {
    disconnecting.value = false
  }
}

// Backdrop klik-utk-tutup naif ikut tertutup kalau pengguna drag-select teks
// password lalu mouse-up di luar kartu (click tetap muncul di leluhur/backdrop
// meski mousedown & mouseup beda elemen) — tutup cuma kalau keduanya kena backdrop.
let backdropMousedownOnSelf = false
function onBackdropMousedown(e) {
  backdropMousedownOnSelf = e.target === e.currentTarget
}
function onBackdropClick(close, e) {
  if (backdropMousedownOnSelf && e.target === e.currentTarget) close()
}

const passwordCopied = ref(false)
async function copyPassword(password) {
  try {
    await navigator.clipboard.writeText(password)
    passwordCopied.value = true
    setTimeout(() => { passwordCopied.value = false }, 1500)
  } catch {
    // Clipboard API tidak tersedia (mis. bukan konteks aman) — abaikan diam-diam.
  }
}

// Reset password anggota — password lama langsung tak berlaku begitu di-reset.
const resettingPassword = ref(false)
const resetCredentials = ref(null)
async function resetPassword() {
  if (resettingPassword.value) return
  const nama = member.value?.name || 'this athlete'
  if (!window.confirm(`Reset password for ${nama}? Their old password will stop working immediately.`)) return
  resettingPassword.value = true
  try {
    resetCredentials.value = await resetMemberPassword(athleteId.value)
  } catch (e) {
    showToast(e?.message || 'Failed to reset password', 'error')
  } finally {
    resettingPassword.value = false
  }
}

// Permintaan penghapusan data dari atlet: hapus profil, aktivitas, progres & akunnya
// (Edge Function `strava-delete-data`). Tak bisa dibatalkan, jadi minta konfirmasi dulu.
const deleting = ref(false)
async function hapusData() {
  if (deleting.value) return
  const nama = member.value?.name || 'this athlete'
  if (!window.confirm(`Delete ALL data for ${nama} (profile, activities, XP, and account)? This action cannot be undone.`)) return
  deleting.value = true
  autoSyncAttempted.value = true // cegah auto-sync jalan lagi saat data kosong
  try {
    const res = await deleteParticipantData(athleteId.value)
    if (res?.wasConnected && !res.deauthorized) showToast('Data deleted, but Strava did not confirm — check the connected count in Strava', 'error')
    else showToast('Athlete data deleted successfully')
    kembali()
  } catch (e) {
    showToast(e?.message || 'Failed to delete athlete data', 'error')
  } finally {
    deleting.value = false
  }
}

watch(detail, (d) => {
  if (d?.profile && isStravaAthlete.value && (d.activities || []).length === 0 && !autoSyncAttempted.value) {
    autoSyncAttempted.value = true
    syncFromStrava()
  }
})

const MAX_BARS = 14 // batasi jumlah bar biar grafik tak melebar tak terkendali di rentang panjang

// Bentuk `member` dari data nyata (profil + aktivitas dalam periode filter), lengkap
// dengan agregat ringkas — semuanya mengikuti rentang tanggal yang dipilih admin.
const member = computed(() => {
  const d = detail.value
  if (!d?.profile) return null
  const acts = d.activities || []
  const runs = acts.filter((a) => a.type === 'run')
  const distanceKm = runs.reduce((s, a) => s + (a.distanceKm || 0), 0)
  const maxKm = Math.max(1, ...runs.map((a) => a.distanceKm || 0))
  const barRuns = runs.slice(0, MAX_BARS).reverse()
  const last = acts[0]
  return {
    name: d.profile.name,
    avatar: d.profile.avatar,
    peran: 'Athlete',
    spesialisasi: 'ARFF',
    city: d.profile.city || '—',
    aktif: true,
    memberId: `#${d.profile.athleteId}`,
    weight: d.profile.weight ? `${d.profile.weight} kg` : '—',
    height: d.profile.height ? `${d.profile.height} cm` : '—',
    sex: d.profile.sex,
    joined: '—',
    birthDate: d.profile.birthDate,
    employmentStatus: d.profile.employmentStatus,
    competency: d.profile.competency,
    certificatePath: d.profile.certificatePath,
    bars: barRuns.map((a) => Math.round(((a.distanceKm || 0) / maxKm) * 100)),
    barLabels: barRuns.map((a) => new Date(a.startDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })),
    stats: {
      distanceKm: distanceKm.toFixed(1),
      avgHr: last?.avgHeartrate ? Math.round(last.avgHeartrate) : '—',
      effort: last?.sufferScore ?? '—',
      bmi: calcBmi(d.profile.weight, d.profile.height),
    },
    activities: acts.map((a) => ({
      type: a.type === 'run' ? 'Run' : 'Gym',
      name: a.name,
      meta: a.type === 'run'
        ? `${a.distanceKm ?? '—'} km · ${a.durationLabel ?? '—'}`
        : `${a.durationLabel ?? '—'} · ${a.avgHeartrate ? Math.round(a.avgHeartrate) + ' bpm' : '—'}`,
      date: a.startDate ? new Date(a.startDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short' }) : '—',
      source: a.source,
    })),
  }
})

const initials = computed(() =>
  member.value ? member.value.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() : '',
)

function kembali() {
  router.push('/admin/anggota')
}

const icons = {
  run: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>',
  gym: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/></svg>',
  distance: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>',
  heart: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
  effort: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
}

// bmiCategory() returns Indonesian labels (shared with the member profile
// screens, which have their own display mapping) — map to English here too.
const BMI_LABEL_EN = { Kurus: 'Underweight', Normal: 'Normal', Gemuk: 'Overweight', Obesitas: 'Obese' }
function bmiCategoryLabel(bmi) {
  const cat = bmiCategory(bmi)
  return cat ? (BMI_LABEL_EN[cat] || cat) : cat
}

const quickStats = computed(() => {
  if (!member.value) return []
  const s = member.value.stats
  return [
    { label: 'Km This Period', value: s.distanceKm, cls: 'is-orange', icon: icons.distance },
    { label: 'Avg HR (bpm)', value: String(s.avgHr), cls: 'is-blue', icon: icons.heart },
    { label: 'Relative Effort', value: String(s.effort), cls: 'is-green', icon: icons.effort },
    { label: 'BMI', value: s.bmi != null ? `${s.bmi} · ${bmiCategoryLabel(s.bmi)}` : '—', cls: 'is-purple', icon: icons.gym },
  ]
})

// Status pegawai/kompetensi tersimpan huruf kecil di DB (lihat migrasi
// athlete_registration.sql) — kapital cuma utk tampilan.
const EMPLOYMENT_STATUS_LABEL = { organik: 'Organik', penunjang: 'Penunjang' }
const COMPETENCY_LABEL = { basic: 'Basic', junior: 'Junior', senior: 'Senior' }

function calcAge(birthDateStr) {
  if (!birthDateStr) return null
  const today = new Date()
  const birth = new Date(birthDateStr)
  let age = today.getFullYear() - birth.getFullYear()
  const beforeBirthday = today.getMonth() < birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())
  if (beforeBirthday) age--
  return age
}

function formatBirthDate(birthDateStr) {
  if (!birthDateStr) return '—'
  const label = new Date(`${birthDateStr}T00:00:00`).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
  const age = calcAge(birthDateStr)
  return age != null ? `${label} (${age} yrs)` : label
}

const SEX_LABEL = { M: 'Male', F: 'Female' }

const infoDiri = computed(() => {
  if (!member.value) return []
  const m = member.value
  const canPreviewCert = m.competency === 'senior' && !!m.certificatePath
  return [
    { label: 'Member ID', value: m.memberId },
    { label: 'Role', value: m.peran },
    { label: 'Specialization', value: m.spesialisasi },
    { label: 'Date of Birth', value: formatBirthDate(m.birthDate) },
    { label: 'Gender', value: SEX_LABEL[m.sex] || '—' },
    { label: 'City', value: m.city },
    { label: 'Height', value: m.height },
    { label: 'Weight', value: m.weight },
    { label: 'Employee Status', value: EMPLOYMENT_STATUS_LABEL[m.employmentStatus] || '—' },
    { label: 'Competency', value: COMPETENCY_LABEL[m.competency] || '—' },
    { label: 'Certificate', value: canPreviewCert ? 'View Certificate' : m.certificatePath ? 'Uploaded' : 'Not uploaded', clickable: canPreviewCert },
    { label: 'Joined', value: m.joined },
    { label: 'Status', value: m.aktif ? 'On Duty' : 'Inactive' },
  ]
})

const filters = ['All', 'Run', 'Gym']
const activeFilter = ref('All')

const filteredActivities = computed(() => {
  if (!member.value) return []
  return activeFilter.value === 'All'
    ? member.value.activities
    : member.value.activities.filter(a => a.type === activeFilter.value)
})
</script>

<style scoped>
@import '../assets/mobile-ui.css';

.ins-card-linkrow.is-clickable { cursor: pointer; }
.ins-card-linkrow.is-clickable:hover { background: rgba(37, 99, 235, 0.04); }
.ins-cert-link { color: #2563eb; font-weight: 600; }

.ins-back {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  cursor: pointer;
  display: grid;
  place-content: center;
  color: #0f172a;
  background: #ffffff;
  border: 1px solid rgba(37, 99, 235, 0.14);
}

/* Kartu spotlight — identitas + statistik + info (samakan dgn ProfilScreen.vue
   anggota, prefiks .ins- di sini; sama2 putih skrg, bukan panel gelap lagi). */
.ins-card {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  border-radius: 26px;
  padding: 28px 20px 22px;
  background: #ffffff;
  color: #0f172a;
  box-shadow:
    inset 0 0 0 1px rgba(37, 99, 235, 0.14),
    0 24px 60px -30px rgba(15, 23, 42, 0.25);
}
.ins-card::before {
  content: '';
  position: absolute;
  top: -30%;
  right: -12%;
  width: 260px;
  height: 260px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(37, 99, 235, 0.12) 0%, rgba(37, 99, 235, 0) 70%);
  pointer-events: none;
}
.ins-card::after {
  content: '';
  position: absolute;
  bottom: -22%;
  left: -14%;
  width: 220px;
  height: 220px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(124, 58, 237, 0.09) 0%, rgba(124, 58, 237, 0) 70%);
  pointer-events: none;
}

.ins-card-status {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(16, 185, 129, 0.12);
  border: 1px solid rgba(16, 185, 129, 0.3);
  color: #059669;
  font-size: 11.5px;
  font-weight: 700;
  margin-bottom: 18px;
}
.ins-card-status.is-off { background: rgba(120, 113, 108, 0.12); border-color: rgba(120, 113, 108, 0.3); color: #57534e; }
.ins-card-status-dot { width: 6px; height: 6px; border-radius: 50%; background: #059669; box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.22); }
.ins-card-status.is-off .ins-card-status-dot { background: #78716c; box-shadow: 0 0 0 3px rgba(120, 113, 108, 0.22); }

.ins-card-avatar-wrap {
  position: relative;
  width: 88px;
  height: 88px;
  border-radius: 50%;
  overflow: hidden;
  display: grid;
  place-content: center;
  border: 3px solid rgba(37, 99, 235, 0.18);
  margin-bottom: 16px;
}
.ins-card-avatar-img { width: 100%; height: 100%; object-fit: cover; }
.ins-card-avatar-fallback {
  width: 100%;
  height: 100%;
  display: grid;
  place-content: center;
  font-size: 28px;
  font-weight: 700;
  color: #ffffff;
  background: linear-gradient(45deg, rgb(252, 100, 45) 0%, rgb(255, 145, 77) 100%);
}

.ins-card-name {
  position: relative;
  margin: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: "Barlow", system-ui, sans-serif;
  font-size: 21px;
  font-weight: 600;
  letter-spacing: -0.2px;
}
.ins-verified { flex-shrink: 0; }

.ins-card-role { position: relative; margin: 5px 0 0; font-size: 13px; color: rgba(15, 23, 42, 0.55); }

/* Pill berwarna per metrik (data sudah punya "cls" sejak awal tapi tak
   pernah dipakai di template — sekarang disambungkan), senada dengan
   statistik ringkas di Profil peserta supaya tak terasa flat/monoton. */
.ins-card-stats {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 7px;
  width: 100%;
  margin-top: 22px;
}
.ins-card-stat {
  position: relative;
  min-width: 0;
  padding: 11px 5px 9px;
  border-radius: 14px;
  background: rgba(37, 99, 235, 0.07);
  border: 1px solid rgba(37, 99, 235, 0.2);
  overflow: hidden;
}
.ins-card-stat::before {
  content: '';
  position: absolute; left: 10px; right: 10px; top: 0; height: 3px;
  border-radius: 0 0 3px 3px;
  background: #2563eb;
  opacity: 0.85;
}
.ins-card-stat.is-orange { background: rgba(217, 119, 6, 0.08); border-color: rgba(217, 119, 6, 0.24); }
.ins-card-stat.is-orange::before { background: #d97706; }
.ins-card-stat.is-orange .ins-card-stat-value { color: #b45309; }
.ins-card-stat.is-green { background: rgba(5, 150, 105, 0.08); border-color: rgba(5, 150, 105, 0.24); }
.ins-card-stat.is-green::before { background: #059669; }
.ins-card-stat.is-green .ins-card-stat-value { color: #047857; }
.ins-card-stat.is-purple { background: rgba(124, 58, 237, 0.08); border-color: rgba(124, 58, 237, 0.24); }
.ins-card-stat.is-purple::before { background: #7c3aed; }
.ins-card-stat.is-purple .ins-card-stat-value { color: #6d28d9; }
.ins-card-stat-value { margin: 0; font-size: 12.5px; font-weight: 700; color: #1d4ed8; letter-spacing: -0.1px; line-height: 1.25; overflow-wrap: break-word; }
.ins-card-stat-label { margin: 4px 0 0; font-size: 10.5px; color: rgba(15, 23, 42, 0.55); line-height: 1.3; }

.ins-card-tabs {
  position: relative;
  display: flex;
  gap: 4px;
  width: 100%;
  margin-top: 22px;
  padding: 4px;
  border-radius: 12px;
  background: rgba(37, 99, 235, 0.06);
}
.ins-card-tab {
  flex: 1;
  border: none;
  cursor: pointer;
  font-family: inherit;
  padding: 9px;
  border-radius: 9px;
  font-size: 12.5px;
  font-weight: 700;
  background: none;
  color: rgba(15, 23, 42, 0.55);
  transition: background 0.15s ease, color 0.15s ease;
}
.ins-card-tab.is-active { background: #ffffff; color: #1d4ed8; border: 1px solid rgba(37, 99, 235, 0.18); box-shadow: 0 4px 10px -6px rgba(15, 23, 42, 0.2); }

.ins-card-tab-content { position: relative; width: 100%; margin-top: 12px; display: flex; flex-direction: column; gap: 8px; }

.ins-card-linkrow {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  box-sizing: border-box;
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(37, 99, 235, 0.04);
  text-align: left;
}
.ins-card-linkrow-label { flex: 1; min-width: 0; font-size: 13px; font-weight: 600; color: rgba(15, 23, 42, 0.6); }
.ins-card-linkrow-value { font-size: 13.5px; font-weight: 700; color: #0f172a; white-space: nowrap; }

.ins-card-cta {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  margin-top: 18px;
  padding: 15px;
  border: none;
  cursor: pointer;
  border-radius: 16px;
  font-family: inherit;
  font-size: 14px;
  font-weight: 700;
  color: #ffffff;
  background: linear-gradient(45deg, rgb(252, 100, 45) 0%, rgb(255, 145, 77) 100%);
  box-shadow: 0 16px 32px -16px rgba(252, 76, 2, 0.7);
  transition: transform 0.15s ease;
}
.ins-card-cta:hover:not(:disabled) { transform: translateY(-1px); }
.ins-card-cta:disabled { opacity: 0.65; cursor: default; }

.ins-card-secondary {
  width: 100%;
  margin-top: 10px;
  padding: 12px;
  border: 1px solid rgba(15, 23, 42, 0.18);
  border-radius: 16px;
  background: transparent;
  cursor: pointer;
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  color: #0f172a;
}
.ins-card-secondary:hover:not(:disabled) { background: rgba(15, 23, 42, 0.05); }
.ins-card-secondary:disabled { opacity: 0.65; cursor: default; }

.ins-card-danger {
  width: 100%;
  margin-top: 10px;
  padding: 12px;
  border: 1px solid rgba(220, 38, 38, 0.35);
  border-radius: 16px;
  background: transparent;
  cursor: pointer;
  font-family: inherit;
  font-size: 13px;
  font-weight: 700;
  color: #dc2626;
}
.ins-card-danger:hover:not(:disabled) { background: rgba(220, 38, 38, 0.08); }
.ins-card-danger:disabled { opacity: 0.65; cursor: default; }

/* Grafik jarak */
.ins-chart { display: flex; align-items: flex-end; gap: 8px; height: 96px; }
.ins-chart-col { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 8px; height: 100%; justify-content: flex-end; }
.ins-chart-bar { width: 100%; max-width: 24px; border-radius: 6px; background: linear-gradient(180deg, #60a5fa, #2563eb); }
.ins-chart-label { font-size: 10.5px; color: rgba(15, 23, 42, 0.5); }

/* Aktivitas + filter */
.ins-act-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }

.ins-sync-ic { flex-shrink: 0; }

.ins-filter-row {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;
}
.ins-filter-row::-webkit-scrollbar { display: none; }

.ins-filter-chip {
  flex: 0 0 auto;
  border: none;
  cursor: pointer;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 700;
  padding: 8px 16px;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid rgba(37, 99, 235, 0.16);
  color: rgba(15, 23, 42, 0.65);
  transition: all 0.15s ease;
}

.ins-filter-chip.is-active {
  color: #ffffff;
  background: linear-gradient(45deg, #2563eb 0%, #3b82f6 100%);
}

.ins-act-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  align-content: start;
  gap: 10px;
  margin-top: 12px;
}

/* Log lengkap tanpa paginasi — dibatasi tinggi & scroll sendiri biar halaman tak melar. */
.ins-act-list--scroll {
  max-height: 480px;
  overflow-y: auto;
  padding-right: 4px;
}

.ins-act-item {
  display: flex;
  align-items: center;
  gap: 12px;
  background: #ffffff;
  border: 1px solid rgba(37, 99, 235, 0.14);
  border-radius: 16px;
  padding: 12px 14px;
  box-shadow: 0 16px 32px -28px rgba(15, 23, 42, 0.18);
}

.ins-act-ic { width: 40px; height: 40px; border-radius: 12px; flex-shrink: 0; display: grid; place-content: center; }
.ins-act-ic.is-orange { background: rgba(37, 99, 235, 0.12); color: #1d4ed8; }
.ins-act-ic.is-blue   { background: rgba(245, 158, 11, 0.14); color: #b45309; }

.ins-act-body { flex: 1; min-width: 0; }
.ins-act-name { margin: 0; font-size: 13.5px; font-weight: 700; color: #0f172a; }
.ins-act-manual-tag {
  display: inline-block; vertical-align: middle; margin-left: 4px;
  font-size: 9px; font-weight: 700; letter-spacing: 0.3px; text-transform: uppercase;
  padding: 2px 6px; border-radius: 999px;
  background: rgba(245, 158, 11, 0.14); color: #b45309;
}
.ins-act-meta { margin: 3px 0 0; font-size: 11.5px; color: rgba(15, 23, 42, 0.6); }
.ins-act-date { font-size: 11.5px; font-weight: 700; color: rgba(15, 23, 42, 0.5); white-space: nowrap; }

.ins-act-empty {
  grid-column: 1 / -1;
  text-align: center;
  color: rgba(15, 23, 42, 0.5);
  padding: 24px;
  font-size: 13px;
}

.ins-notfound {
  text-align: center;
  color: rgba(15, 23, 42, 0.5);
  padding: 40px;
  font-size: 14px;
}

/* ── Reset Password: dialog password baru ── */
.an-add-backdrop {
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

.an-add-card {
  width: 100%;
  max-width: 380px;
  max-height: 90vh;
  overflow-y: auto;
}

.an-add-title {
  margin: 0 0 6px;
  font-family: "Barlow", system-ui, sans-serif;
  font-size: 19px;
  font-weight: 700;
  color: #0f172a;
}

.an-add-sub {
  margin: 0 0 16px;
  font-size: 12.5px;
  color: rgba(15, 23, 42, 0.6);
}

.an-cred-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  margin-bottom: 10px;
  border-radius: 14px;
  background: rgba(37, 99, 235, 0.05);
  border: 1.5px solid rgba(37, 99, 235, 0.14);
}
.an-cred-row span { font-size: 12px; color: rgba(15, 23, 42, 0.55); font-weight: 700; }
.an-cred-row strong { font-size: 13.5px; color: #0f172a; }
.an-cred-value { display: inline-flex; align-items: center; gap: 6px; }

.an-copy-btn {
  flex: 0 0 auto;
  display: grid;
  place-content: center;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: rgba(15, 23, 42, 0.4);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}
.an-copy-btn:hover {
  background: rgba(37, 99, 235, 0.1);
  color: rgba(15, 23, 42, 0.7);
}

.gp-submit {
  margin-top: 8px;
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
}
</style>
