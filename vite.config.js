import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig(({ command }) => ({
  plugins: [
    // Self-signed HTTPS is only needed for local dev/preview camera testing; Vercel serves HTTPS natively
    command === 'serve' ? basicSsl() : null,
  ].filter(Boolean),
  server: {
    host: true, // Allows testing on mobile devices connected to the same network
    port: 5173,
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    chunkSizeWarningLimit: 3000,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
}));
