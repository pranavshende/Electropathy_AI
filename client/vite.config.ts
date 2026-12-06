import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
const apiProxyTarget = process.env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:5000';
const spaHtmlBypass = (req: { headers?: { accept?: string } }) => {
  if (req.headers?.accept?.includes('text/html')) {
    return '/index.html';
  }
};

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
        changeOrigin: true,
        bypass: spaHtmlBypass
      },
      '/doctor': {
        target: apiProxyTarget,
        changeOrigin: true,
        bypass: spaHtmlBypass
      },
      '/patients': {
        target: apiProxyTarget,
        changeOrigin: true,
        bypass: spaHtmlBypass
      },
      '/conversations': {
        target: apiProxyTarget,
        changeOrigin: true,
        bypass: spaHtmlBypass
      },
      '/admin': {
        target: apiProxyTarget,
        changeOrigin: true,
        bypass: spaHtmlBypass
      }
    }
  }
})
