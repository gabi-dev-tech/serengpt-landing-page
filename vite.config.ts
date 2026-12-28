import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { languages, type Language } from './src/config';
import { renderPage, renderRobots, renderSitemap } from './src/page/render';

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
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: renderSitemap(base) });
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: renderRobots(base) });
    },
    handleHotUpdate({ file, server }) {
      if (/src[\\/](i18n|page|config)/.test(file)) server.ws.send({ type: 'full-reload' });
    },
  };
}

/** Guarda lo que dibuja pruebas/reserva.html. Solo en desarrollo, solo desde este equipo y solo con estos nombres. */
function pageImages(): Plugin {
  return {
    name: 'imagenes-de-la-pagina',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__imagenes', (request, response) => {
        const file = (request.url ?? '').slice(1);
        const local = /^(::1|(::ffff:)?127\.0\.0\.1)$/.test(request.socket.remoteAddress ?? '');
        const known = /^(reserva\.json|plano\.json|apple-touch-icon\.png|compartir\/(es|fr|en)\.jpg|reserva\/((es|fr|en)\/)?[1-8]-(ancha|alta)\.webp)$/.test(file);
        if (request.method !== 'POST' || !local || !known) {
          response.statusCode = 403;
          response.end('No permitido');
          return;
        }
        const chunks: Buffer[] = [];
        request.on('data', (chunk: Buffer) => chunks.push(chunk));
        request.on('end', () => {
          const target = file === 'reserva.json' ? path.join(root, 'src/page/reserva.json') : path.join(root, 'public', file);
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, Buffer.concat(chunks));
          response.end();
        });
      });
    },
  };
}

export default defineConfig({
  root,
  // Si la landing se publica en una subcarpeta: BASE=/carpeta/ npm run build
  base: process.env.BASE ?? '/',
  plugins: [localizedPages(), pageImages()],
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
