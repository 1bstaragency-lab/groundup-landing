import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  use: { screenshot: 'on', baseURL: 'http://127.0.0.1:4173', channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    env: { VITE_SUPABASE_URL: 'https://client-test.supabase.co', VITE_SUPABASE_ANON_KEY: 'client-test-public-key' },
  },
})
