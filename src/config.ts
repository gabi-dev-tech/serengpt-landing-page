// Enlaces y opciones de la landing. Cambia una dirección aquí y cambia en toda la página.
export const languages = ['es', 'fr', 'en'] as const;
export type Language = (typeof languages)[number];

/** Nombre de cada idioma en ese idioma. */
export const languageNames: Record<Language, string> = { es: 'Español', fr: 'Français', en: 'English' };

/** Idioma cuando el navegador no pide ninguno de los tres. */
export const fallbackLanguage: Language = 'en';

/** Dominio donde se publicará la landing. Se usa en canonical, hreflang y la imagen para compartir. */
export const site = 'https://serengpt.ai';

const app = 'https://serengpt.ai';

export type LinkKey = 'primary' | 'login' | 'privacy' | 'contact' | 'profile' | 'cv' | 'matches' | 'jobFitness' | 'jobMarket';

export const links: Record<LinkKey, (language: Language) => string> = {
  primary: (l) => `${app}/${l}/onboarding`,
  login: (l) => `${app}/${l}/onboarding`,
  privacy: (l) => `${app}/${l}/privacy-policy`,
  contact: (l) => `${app}/${l}/contacts`,
  // Una por herramienta. De momento todas llevan a la misma página.
  // El botón de la cabecera usa la de la herramienta que se está viendo.
  profile: (l) => `${app}/${l}/onboarding`,
  cv: (l) => `${app}/${l}/onboarding`,
  matches: (l) => `${app}/${l}/onboarding`,
  jobFitness: (l) => `${app}/${l}/onboarding`,
  jobMarket: (l) => `${app}/${l}/onboarding`,
};

/** Video de presentación. Se muestra solo en la primera visita. */
export const intro = {
  enabled: true,
  file: 'intro/serengpt-intro.mp4',
  /** Segundo en el que el logo ya está completo. */
  end: 2.28,
};
