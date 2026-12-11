// src/store/manualActivityModal.js
// Buka/tutup ManualActivityModal (dipanggil dari Home) + penanda waktu upload
// terakhir sukses, supaya Home bisa `watch` dan refresh activities/achievements.
import { reactive, readonly } from 'vue'

const state = reactive({ open: false, uploadedAt: 0 })

export function openManualActivityModal() {
  state.open = true
}

export function closeManualActivityModal() {
  state.open = false
}

export function notifyManualActivityUploaded() {
  state.uploadedAt = Date.now()
}

export const manualActivityModalState = readonly(state)
