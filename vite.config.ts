import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

// three e os módulos do jogo não entram no pacote: o navegador os carrega do servidor, os mesmos arquivos da partida
const external = (id: string) => id === 'three' || id.startsWith('three/') || id.startsWith('/js/') || id.startsWith('/shared/');

export default defineConfig({
  base: '/editor-app/', publicDir: false,
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./editor-ui', import.meta.url)) } },
  build: {
    outDir: 'public/editor-app', emptyOutDir: true, cssCodeSplit: false,
    rollupOptions: {
      input: { app: 'editor-ui/main.tsx', studio: 'editor-ui/studio/main.tsx' }, external,   // editor de níveis e IDE
      output: { entryFileNames: '[name].js', chunkFileNames: 'chunk-[name]-[hash].js', assetFileNames: asset => asset.name?.endsWith('.css') ? 'app.css' : '[name][extname]' }
    }
  }
});
