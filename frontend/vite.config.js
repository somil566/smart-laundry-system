import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const adminPath = env.VITE_ADMIN_PATH || process.env.ADMIN_SECRET_PATH || '/ll-portal-secret'
  const adminGateKey = env.VITE_ADMIN_GATE_KEY || process.env.ADMIN_GATE_KEY || ''

  return {
    plugins: [react()],
    define: {
      'import.meta.env.VITE_ADMIN_PATH': JSON.stringify(adminPath),
      'import.meta.env.VITE_ADMIN_GATE_KEY': JSON.stringify(adminGateKey)
    }
  }
})
