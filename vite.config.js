import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'lucide-react'],
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          exports: ['xlsx', 'jspdf', 'html2canvas']
        }
      }
    }
  }
});
