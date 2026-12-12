import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

// Historical bookmarks remain valid in the production GitHub Pages build.
const legacyPages = [
  'home.html', 'produk.html', 'contak.html',
  'assets/makanan/Ketoprak.html', 'assets/makanan/Nasi goreng.html',
  'assets/makanan/Pempek Palembang.html', 'assets/makanan/Pepes Ayam.html',
  'assets/makanan/Sate Ayam.html',
];
export default defineConfig({
  base: '/',
  plugins: [{
    name: 'preserve-legacy-recipe-links',
    generateBundle() {
      for (const fileName of legacyPages) this.emitFile({ type: 'asset', fileName, source: readFileSync(new URL(fileName, import.meta.url), 'utf8') });
    },
  }],
});
