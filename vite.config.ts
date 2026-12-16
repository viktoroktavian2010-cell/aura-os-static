import { readdirSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const projectRoot = dirname(fileURLToPath(import.meta.url));
const publicRoot = join(projectRoot, 'public');

function listPublicAudioFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return listPublicAudioFiles(path);
    return entry.isFile() && /\.mp3$/i.test(entry.name)
      ? [relative(publicRoot, path).split(sep).join('/')]
      : [];
  });
}

const publicAudioFiles = listPublicAudioFiles(join(publicRoot, 'audio'));

export default defineConfig({
  define: { __AURA_PUBLIC_AUDIO_FILES__: JSON.stringify(publicAudioFiles) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['aura-mark.svg'],
      manifest: {
        name: 'Obsidian Gold — Aura OS',
        short_name: 'Aura OS',
        description: 'Автономная персональная цифровая экосистема',
        lang: 'ru',
        theme_color: '#050507',
        background_color: '#050507',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [{ src: '/aura-mark.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,webmanifest,mp4,jpg}'],
        navigateFallback: 'index.html'
      }
    })
  ],
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: ['.manus.computer']
  },
  preview: { host: '0.0.0.0', port: 4173, strictPort: true, allowedHosts: ['.manus.computer'] }
});
