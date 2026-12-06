import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/')) return 'three-vendor';
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/') || id.includes('node_modules/lucide-react/')) {
            return 'react-vendor';
          }
          if (id.includes('/src/data/ikeaCatalog') || id.includes('/src/i18n/')) {
            return 'catalog-i18n';
          }
        },
      },
    },
  },
});
