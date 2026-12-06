import { defineConfig } from 'vite';
import { studioSourceSnapshot } from './scripts/studio-source.ts';

export default defineConfig({
  plugins: [studioSourceSnapshot()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      input: { main: 'index.html', profile: 'profile.html', studio: 'studio.html', voiceLab: 'voice-lab.html' },
      output: { manualChunks: { three: ['three'] } },
    },
  },
});
