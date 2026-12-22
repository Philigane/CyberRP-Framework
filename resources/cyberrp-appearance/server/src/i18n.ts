import enFile from '../../locales/en.json';
import frFile from '../../locales/fr.json';

/** Server texts of the resource, read from `locales/<code>.json` (the only source). */
export const fr: Record<string, string> = frFile.server;
export const en: Record<string, string> = enFile.server;
