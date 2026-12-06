import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
const apiProxyTarget = process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:5000';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss()
  ],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: apiProxyTarget,
        changeOrigin: true
      },
      '/auth': {
        target: apiProxyTarget,
        changeOrigin: true
      },
      '/doctor': {
        target: apiProxyTarget,
        changeOrigin: true
      },
      '/patients': {
        target: apiProxyTarget,
        changeOrigin: true
      },
      '/conversations': {
        target: apiProxyTarget,
        changeOrigin: true
      },
      '/admin': {
        target: apiProxyTarget,
        changeOrigin: true
      }
    }
  }
})
