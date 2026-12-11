<template>
<div class="sp-page">
  <main class="sp-card">
    <img src="../assets/img/almira-logo.png" alt="Almira" class="sp-logo" />
    <h1 class="sp-title">Almira Help &amp; Privacy</h1>
    <p class="sp-lead">
      Almira is a private fitness app for the Airport Rescue and Fire Fighting (ARFF) unit at Yogyakarta
      International Airport. Joining is voluntary.
    </p>

    <section class="sp-section">
      <h2>What we access from Strava</h2>
      <p>
        When you connect Strava we ask only for the <strong>read</strong> and <strong>activity:read</strong>
        permissions. Private ("Only Me") activities are not accessed. We sync your running and gym
        activities from the last 90 days and store: distance, duration, elevation, average speed, heart
        rate, effort score, calories and start date, plus your name and profile photo.
      </p>
    </section>

    <section class="sp-section">
      <h2>How your data is used</h2>
      <ul>
        <li>To show you your own statistics and weekly position in the app.</li>
        <li>Your Strava data is not shown to other members.</li>
        <li>Program administrators can view participants' activity data to run the program.</li>
        <li>We do not sell or share your data with third parties, and do not use it for advertising.</li>
        <li>It is not used for performance evaluation or employment decisions.</li>
      </ul>
    </section>

    <section class="sp-section">
      <h2>Disconnect from Strava</h2>
      <p>
        You can disconnect at any time: in the app go to <strong>Profile → Disconnect</strong>, or in Strava go to
        <strong>Settings → My Apps → Almira → Revoke Access</strong>. Either way, Almira can no longer read your
        Strava activities.
      </p>
    </section>

    <section class="sp-section">
      <h2>Delete my data</h2>
      <p>
        To have all your stored data permanently deleted (profile, activities, uploaded certificates and activity files, progress and account), email us
        and an administrator will delete it.
      </p>
    </section>

    <section class="sp-section">
      <h2>Contact support</h2>
      <p>
        Email <a :href="`mailto:${SUPPORT_EMAIL}`">{{ SUPPORT_EMAIL }}</a>
      </p>
    </section>

    <p class="sp-footer">Almira uses the Strava API. Powered by Strava.</p>
    <RouterLink class="sp-back" :to="{ name: 'SignIn' }">Back to sign in</RouterLink>
  </main>
</div>
</template>

<script setup>
import { RouterLink } from 'vue-router'

const SUPPORT_EMAIL = 'yia.ti@injourneyairports.id'
</script>

<style scoped>
.sp-page { min-height: 100vh; padding: 24px 16px; display: flex; justify-content: center; background: #f4f6f8; color: #0f172a; }
.sp-card { width: 100%; max-width: 560px; padding: 24px 22px; border-radius: 20px; background: #fff; box-shadow: 0 10px 30px -18px rgba(15, 23, 42, 0.35); }
.sp-logo { display: block; height: 44px; margin: 0 auto 14px; }
.sp-title { margin: 0 0 8px; font-size: 22px; font-weight: 800; text-align: center; }
.sp-lead { margin: 0 0 18px; font-size: 14px; line-height: 1.55; text-align: center; opacity: 0.75; }
.sp-section { margin-top: 18px; }
.sp-section h2 { margin: 0 0 6px; font-size: 15px; font-weight: 700; }
.sp-section p, .sp-section li { font-size: 14px; line-height: 1.6; }
.sp-section ul { margin: 0; padding-left: 18px; }
.sp-section a { color: #fc4c02; font-weight: 600; }
.sp-footer { margin: 24px 0 0; font-size: 12px; text-align: center; opacity: 0.6; }
.sp-back { display: block; margin-top: 10px; font-size: 13px; text-align: center; color: #fc4c02; }
</style>
