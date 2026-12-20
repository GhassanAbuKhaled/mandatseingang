/**
 * Technischer Benutzer, über den die API die Triage beim Anlegen speichert (`AppDeps.kiDienst`).
 * Rolle `ki_dienst` in `app_metadata`: darf in der Datenbank nur Triagen für offene Anfragen
 * einfügen und nichts lesen; die API lehnt sein Token ab (keine Rolle der App). Das Passwort
 * erzeugt `npm run setup` zufällig in `.env.local` (`KI_DIENST_PASSWORT`); es ist nicht der
 * geheime Schlüssel. Produktion: Warteschlange mit eigenem Worker und eigenem Zugang.
 */
export const KI_DIENST = {
  id: '00000000-0000-4000-8000-00000000000a',
  email: 'ki-dienst@musterkanzlei.test',
  name: 'KI-Dienst',
  role: 'ki_dienst',
} as const;
