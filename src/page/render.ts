// Escribe el HTML completo de cada idioma. Se ejecuta al compilar, no en el navegador.
import fs from 'node:fs';
import path from 'node:path';
import { fallbackLanguage, intro, languageNames, languages, links, site, type Language, type LinkKey } from '../config';
import { READING } from '../sections/reading';
import widths from './manrope-700.json';
import { FLAT, SLOW_KEY, STILL } from './modes';
import reserves from './reserva.json';

export type SectionKey = 'home' | 'open' | 'profile' | 'cv' | 'matches' | 'jobFitness' | 'jobMarket' | 'end';

interface Strings {
  meta: { title: string; description: string; imageAlt: string; locale: string };
  ui: Record<'skip' | 'language' | 'tools' | 'cta' | 'skipIntro' | 'home' | 'privacy' | 'contact' | 'rights', string>;
  /** `title` trae uno o dos cortes de línea: el segundo es para pantallas verticales. */
  sections: Record<SectionKey, { title: string[][]; text: string }>;
  art: unknown;
}

/** Orden de la página. `behind` pone el título detrás del maletín. */
const order: { key: SectionKey; id: string; behind?: boolean; tool?: boolean }[] = [
  { key: 'home', id: 'home', behind: true },
  { key: 'open', id: 'open' },
  { key: 'profile', id: 'profile', tool: true },
  { key: 'cv', id: 'cv', tool: true },
  { key: 'matches', id: 'matches', tool: true },
  { key: 'jobFitness', id: 'job-fitness', behind: true, tool: true },
  { key: 'jobMarket', id: 'job-market', tool: true },
  { key: 'end', id: 'end' },
];

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const advance = widths as Record<string, number>;

/** Ancho de un texto en em, con Manrope 700 y el tracking de los títulos. Un 1 % de margen cubre el redondeo. */
const measure = (text: string) => [...text].reduce((sum, c) => sum + (advance[c] ?? 0.62) - 0.045, 0) * 1.01;

function titleMarkup(cuts: string[][]): { html: string; style: string } {
  const wide = cuts[0];
  const tall = cuts[1] ?? wide;
  const ends = (lines: string[]) => {
    const set = new Set<number>();
    let n = 0;
    for (const line of lines.slice(0, -1)) set.add((n += line.split(' ').length));
    return set;
  };
  const a = ends(wide);
  const b = ends(tall);
  const words = wide.join(' ').split(' ');
  // Un solo texto con dos juegos de cortes: el lector de pantalla lo lee una vez.
  const html = words
    .map((w, i) => {
      if (i === 0) return escape(w);
      const cut = a.has(i) && b.has(i) ? '<br>' : a.has(i) ? '<br class="solo-ancho">' : b.has(i) ? '<br class="solo-alto">' : '';
      return ` ${cut}${escape(w)}`;
    })
    .join('');
  const em = (lines: string[]) => Math.max(...lines.map(measure)).toFixed(2);
  const style = [
    `--em:${em(wide)}`,
    `--lineas:${wide.length}`,
    `--em-alto:${em(tall)}`,
    `--lineas-alto:${tall.length}`,
    `--em-1:${measure(wide[0]).toFixed(2)}`,
    `--em-2:${measure(wide[wide.length - 1]).toFixed(2)}`,
  ].join(';');
  return { html, style };
}

function logo(root: string): string {
  const svg = fs.readFileSync(path.join(root, 'marca/logo.svg'), 'utf8');
  const shapes = [...svg.matchAll(/<(?:path|rect) id="(Trazado|Rectángulo)_(\d+)"[^>]*\/>/g)].filter((m) => m[2] !== '321');
  const clean = (tag: string) => tag.replace(/ (?:id|data-name|fill)="[^"]*"/g, '');
  const pick = (test: (n: number, kind: string) => boolean) =>
    shapes.filter((m) => test(Number(m[2]), m[1])).map((m) => clean(m[0])).join('');
  const symbol = pick((n, k) => k === 'Trazado' && n <= 51);
  const word = pick((n, k) => (k === 'Trazado' && n >= 52 && n <= 59) || k !== 'Trazado');
  const motto = pick((n, k) => k === 'Trazado' && n >= 60);
  return `<svg class="logo" viewBox="0 0 273.5 69.3" aria-hidden="true" focusable="false"><g class="logo-simbolo">${symbol}</g><g class="logo-texto">${word}</g><g class="logo-lema">${motto}</g></svg>`;
}

/** Imagen fija de una sección para cuando no hay escena 3D. Las que llevan texto existen en cada idioma. */
function reserve(section: number, tool: boolean, language: Language, base: string): string {
  const [x, y, w, ratio] = (reserves as unknown as Record<string, number[]>)[section];
  const file = (kind: string) => `${base}reserva/${tool ? `${language}/` : ''}${section}-${kind}.webp`;
  return `--ancha:url(${file('ancha')});--alta:url(${file('alta')});--ix:${x};--iy:${y};--iw:${w};--ir:${ratio}`;
}

/** Lo que un buscador puede leer sin interpretar la página. Solo datos que ya están en ella. */
function structuredData(t: Strings, language: Language, page: string, home: string): string {
  const organization = { '@type': 'Organization', '@id': `${home}#organizacion`, name: 'SerenGPT', url: home, logo: `${home}apple-touch-icon.png` };
  const website = { '@type': 'WebSite', '@id': `${home}#sitio`, name: 'SerenGPT', url: home, inLanguage: languages, publisher: { '@id': organization['@id'] } };
  const webpage = {
    '@type': 'WebPage',
    '@id': page,
    url: page,
    name: t.meta.title,
    description: t.meta.description,
    inLanguage: language,
    isPartOf: { '@id': website['@id'] },
    primaryImageOfPage: `${home}compartir/${language}.jpg`,
  };
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': [organization, website, webpage] }).replace(/</g, '\\u003c');
}

/** Mapa del sitio con las tres versiones y su equivalencia. */
export function renderSitemap(base: string): string {
  const address = (l: Language) => `${site}${base}${l}/`;
  const others = [...languages.map((l) => [l, address(l)]), ['x-default', address(fallbackLanguage)]]
    .map(([l, href]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${href}"/>`)
    .join('\n');
  const urls = languages.map((l) => `  <url>\n    <loc>${address(l)}</loc>\n${others}\n  </url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`;
}

export const renderRobots = (base: string) => `User-agent: *\nAllow: /\n\nSitemap: ${site}${base}sitemap.xml\n`;

export function renderPage(root: string, language: Language, base: string): string {
  const t = JSON.parse(fs.readFileSync(path.join(root, `src/i18n/${language}.json`), 'utf8')) as Strings;
  const href = (key: LinkKey) => escape(links[key](language));
  const cta = (extra = '') => `<a class="boton" href="${href('primary')}"${extra}>${escape(t.ui.cta)}</a>`;
  const tools = order.filter((s) => s.tool);

  const sections = order.map((s, i) => {
    const { title, text } = t.sections[s.key];
    const { html, style } = titleMarkup(title);
    const tag = i === 0 ? 'h1' : 'h2';
    // Los títulos que van detrás del objeto separan sus dos líneas para colocarlas arriba y abajo.
    const heading = s.behind
      ? `<${tag} class="titulo" tabindex="-1"><span class="titulo-a">${escape(title[0][0])}</span> <span class="titulo-b">${escape(title[0][1])}</span></${tag}>`
      : `<${tag} class="titulo" tabindex="-1">${html}</${tag}>`;
    const paragraph = `<p class="texto">${escape(text)}</p>`;
    const action = s.key === 'home' || s.key === 'end' ? cta() : '';
    const footer =
      s.key === 'end'
        ? `<footer class="pie"><span>${escape(t.ui.rights)}</span><a href="${href('privacy')}">${escape(t.ui.privacy)}</a><a href="${href('contact')}">${escape(t.ui.contact)}</a></footer>`
        : '';
    const layers = s.behind
      ? `<div class="capa capa-detras">${heading}</div><div class="capa capa-delante"><div class="bloque">${paragraph}${action}</div>${footer}</div>`
      : `<div class="capa capa-delante"><div class="bloque">${heading}${paragraph}${action}</div>${footer}</div>`;
    const link = s.tool ? ` data-enlace="${href(s.key as LinkKey)}"` : '';
    // El ancla queda donde se lee la sección, no donde empieza su transición.
    const anchor = `<span class="ancla" id="${s.id}" tabindex="-1" style="--lectura:${READING[i]}"></span>`;
    return `<section class="seccion${i === 0 ? ' activa' : ''}" data-id="${s.id}" data-seccion="${i + 1}"${link} style="${style};${reserve(i + 1, !!s.tool, language, base)}">${anchor}${layers}</section>`;
  });

  const home = `${site}${base}`;
  const page = `${home}${language}/`;
  const locales = languages
    .filter((l) => l !== language)
    .map((l) => (JSON.parse(fs.readFileSync(path.join(root, `src/i18n/${l}.json`), 'utf8')) as Strings).meta.locale)
    .map((locale) => `<meta property="og:locale:alternate" content="${locale}">`)
    .join('\n');
  const alternates = languages.map((l) => `<link rel="alternate" hreflang="${l}" href="${site}${base}${l}/">`).join('');
  const switcher = languages
    .map(
      (l) =>
        `<a href="${base}${l}/" hreflang="${l}" lang="${l}" aria-label="${l.toUpperCase()}, ${languageNames[l]}"${l === language ? ' aria-current="page"' : ''} data-idioma="${l}">${l.toUpperCase()}</a>`,
    )
    .join('');
  const index = tools
    .map((s, i) => {
      const name = t.sections[s.key].title[0].join(' ');
      return `<li><a href="#${s.id}" data-ir="${order.indexOf(s) + 1}"><span class="indice-numero" aria-hidden="true">${i + 1}</span><span class="indice-nombre">${escape(name)}</span></a></li>`;
    })
    .join('');

  // Antes de pintar: decide el modo y si toca el video, para que nada parpadee. main.ts repite la elección.
  const early = `(function(d,m){if(m('${FLAT}').matches)return;d.classList.add('js');var s=0;try{s=sessionStorage.getItem('${SLOW_KEY}')}catch(e){}if(s||!window.WebGL2RenderingContext){d.classList.add('sin-escena');return}if(m('${STILL}').matches)return;d.classList.add('animado');try{if(${intro.enabled}&&!location.hash&&!(navigator.connection&&navigator.connection.saveData)&&!localStorage.getItem('serengpt-intro'))d.classList.add('con-intro')}catch(e){}})(document.documentElement,matchMedia)`;

  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escape(t.meta.title)}</title>
<meta name="description" content="${escape(t.meta.description)}">
<link rel="canonical" href="${page}">
${alternates}<link rel="alternate" hreflang="x-default" href="${home}${fallbackLanguage}/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="SerenGPT">
<meta property="og:title" content="${escape(t.meta.title)}">
<meta property="og:description" content="${escape(t.meta.description)}">
<meta property="og:url" content="${page}">
<meta property="og:locale" content="${t.meta.locale}">
${locales}
<meta property="og:image" content="${home}compartir/${language}.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escape(t.meta.imageAlt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f7f6f3">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<script type="application/ld+json">${structuredData(t, language, page, home)}</script>
<link rel="preload" href="/fonts/Manrope-Variable-latin.woff2" as="font" type="font/woff2" crossorigin>
<script>${early}</script>
<link rel="stylesheet" href="/src/styles/page.css">
</head>
<body data-activa="1">
<a class="saltar-contenido" href="#contenido">${escape(t.ui.skip)}</a>
<div class="fondo" aria-hidden="true"></div>
<div class="fondo fondo-nuevo" aria-hidden="true"></div>
<canvas class="lienzo" id="lienzo" aria-hidden="true"></canvas>
<header class="cabecera">
<a class="cabecera-logo" href="#home" aria-label="${escape(t.ui.home)}">${logo(root)}</a>
<div class="pildora"><nav class="idiomas" aria-label="${escape(t.ui.language)}">${switcher}</nav>${cta(' data-boton-cabecera')}</div>
</header>
<nav class="indice" aria-label="${escape(t.ui.tools)}"><ol>${index}</ol></nav>
<main id="contenido" tabindex="-1">
${sections.join('\n')}
</main>
<div class="intro" id="intro"><video class="intro-video" muted playsinline preload="none" aria-hidden="true" tabindex="-1" data-src="${base}${intro.file}"></video><button class="intro-saltar" type="button">${escape(t.ui.skipIntro)}</button></div>
<script type="application/json" id="ilustraciones">${JSON.stringify(t.art).replace(/</g, '\\u003c')}</script>
<script type="module" src="/src/main.ts"></script>
</body>
</html>`;
}
