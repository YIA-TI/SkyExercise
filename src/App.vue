<script setup>
import { computed, defineAsyncComponent } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import { authState } from './store/auth.js'
import { bodyMetricsModalState } from './store/bodyMetricsModal.js'
import { leaderboardConsentState } from './store/leaderboardConsent.js'
import { LEADERBOARD_SHARING } from './lib/features.js'
import { employeeInfoModalState } from './store/employeeInfoModal.js'
import { certificatePreviewModalState } from './store/certificatePreviewModal.js'
import { manualActivityModalState } from './store/manualActivityModal.js'
import ToastHost from './components/ToastHost.vue'
import MemberTabBar from './components/MemberTabBar.vue'
import AdminTabBar from './components/AdminTabBar.vue'

// Modal jarang tampil (cuma isi awal / dibuka manual) — muat lazy, jangan ikut bundle awal.
const BodyMetricsModal = defineAsyncComponent(() => import('./components/BodyMetricsModal.vue'))
const LeaderboardConsentModal = defineAsyncComponent(() => import('./components/LeaderboardConsentModal.vue'))
const EmployeeInfoModal = defineAsyncComponent(() => import('./components/EmployeeInfoModal.vue'))
const CertificatePreviewModal = defineAsyncComponent(() => import('./components/CertificatePreviewModal.vue'))
const ManualActivityModal = defineAsyncComponent(() => import('./components/ManualActivityModal.vue'))

// Tab bar dirender di sini (bukan per-screen) supaya TIDAK ikut ter-animasi oleh
// transisi pindah halaman di bawah — nav bar harus terasa statis/persisten.
const route = useRoute()
const showTabBar = computed(() => !route.meta.hideTabBar && route.meta.requiresAuth)

// Jangan tampilkan modal isi data tubuh di atas splash (Welcome Back/Good Bye) —
// baru muncul setelah splash selesai & mendarat di layar sungguhan (mis. Home).
const showBodyMetricsModal = computed(() =>
  authState.userRole === 'anggota' &&
  !route.meta.isSplash &&
  ((!authState.loading && authState.needsBodyMetrics) || bodyMetricsModalState.open),
)

// Persetujuan leaderboard: wajib dipilih sekali (ikut / tidak), sesudah data tubuh terisi; bisa dibuka manual.
const showLeaderboardConsent = computed(() =>
  LEADERBOARD_SHARING &&
  authState.userRole === 'anggota' &&
  !route.meta.isSplash &&
  !showBodyMetricsModal.value &&
  ((!authState.loading && authState.needsLeaderboardConsent) || leaderboardConsentState.open),
)
</script>

<template>
  <RouterView v-slot="{ Component }">
    <Transition name="page" mode="out-in" type="transition">
      <component :is="Component" />
    </Transition>
  </RouterView>
  <MemberTabBar v-if="authState.userRole === 'anggota' && showTabBar" />
  <AdminTabBar v-if="authState.userRole === 'admin' && showTabBar" />
  <BodyMetricsModal v-if="showBodyMetricsModal" />
  <LeaderboardConsentModal v-if="showLeaderboardConsent" />
  <EmployeeInfoModal v-if="employeeInfoModalState.open" />
  <CertificatePreviewModal v-if="certificatePreviewModalState.open" />
  <ManualActivityModal v-if="manualActivityModalState.open" />
  <ToastHost />
</template>

<style scoped>
/* App root — RouterView mengisi seluruh layar */

/* Transisi pindah halaman — fade + naik tipis (mode="out-in": layar lama
   selesai keluar dulu sebelum layar baru masuk, hindari overlap layout). */
.page-enter-active,
.page-leave-active {
  transition: opacity 0.35s ease, transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.page-enter-from {
  opacity: 0;
  transform: translateY(16px) scale(0.98);
}
.page-leave-to {
  opacity: 0;
}
</style>
