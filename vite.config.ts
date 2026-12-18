import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Detects whether a user-supplied /public/avatar.glb exists so the app
      // loads it automatically without issuing a 404 network request when absent.
      {
        name: 'virtual-avatar-check',
        resolveId(id: string) {
          if (id === 'virtual:avatar-check') {
            return '\0virtual:avatar-check';
          }
          return null;
        },
        load(id: string) {
          if (id === '\0virtual:avatar-check') {
            const exists = fs.existsSync(
              path.resolve(import.meta.dirname, 'public', 'avatar.glb'),
            );
            return `export const hasLocalAvatarGlb = ${exists};`;
          }
          return null;
        },
      },
    ],
    // Pre-bundle React, Three.js, R3F, drei, and Framer Motion at boot so lazy
    // discovery with HMR disabled cannot split instances across mismatched deps.
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'lucide-react',
        'three',
        '@react-three/fiber',
        '@react-three/drei',
        'framer-motion',
      ],
    },
    resolve: {
      dedupe: ['react', 'react-dom', 'three'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
