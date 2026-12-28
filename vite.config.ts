import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { languages, type Language } from './src/config';
import { renderPage } from './src/page/render';

const root = import.meta.dirname;

/** Reemplaza el contenido de es/, fr/ y en/index.html por la página ya escrita en su idioma. */
function localizedPages(): Plugin {
  let base = '/';
  return {
    name: 'paginas-por-idioma',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const language = path.relative(root, ctx.filename).split(path.sep)[0] as Language;
        return languages.includes(language) ? renderPage(root, language, base) : html;
      },
    },
    handleHotUpdate({ file, server }) {
      if (/src[\\/](i18n|page|config)/.test(file)) server.ws.send({ type: 'full-reload' });
    },
  };
}

export default defineConfig({
  root,
  // Si la landing se publica en una subcarpeta: BASE=/carpeta/ npm run build
  base: process.env.BASE ?? '/',
  plugins: [localizedPages()],
  // Se piden después del primer pintado: así el servidor de desarrollo no recarga la página al encontrarlos.
  optimizeDeps: { include: ['gsap', 'gsap/ScrollTrigger', 'three', 'three/addons/loaders/GLTFLoader.js', 'three/addons/libs/meshopt_decoder.module.js'] },
  build: {
    target: 'es2022',
    // three.js va en un archivo aparte que se pide después del primer pintado.
    chunkSizeWarningLimit: 800,
    // El video, el modelo y la fuente van como archivos: nada se incrusta.
    assetsInlineLimit: 0,
    rollupOptions: {
      input: ['index.html', ...languages.map((l) => `${l}/index.html`)].map((f) => path.join(root, f)),
    },
  },
});
