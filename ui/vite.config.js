import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
export default { plugins: [react()], base: './', build: { license: { fileName: 'licenses.md' }, outDir: fileURLToPath(new URL('../app/ui', import.meta.url)), emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 1500, modulePreload: { polyfill: false } } };
