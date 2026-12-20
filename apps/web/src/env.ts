// Build-Einstellungen. Jede Variable einzeln lesen: `import.meta.env` als Ganzes würde Vite mit
// allen VITE_-Werten ins Bundle schreiben (auch die Supabase-Werte in die Demo).

/** Demo-Modus: API, Speicher und Anmeldung laufen im Browser (`npm run dev:demo`). */
export const isDemo = import.meta.env.VITE_DEMO === 'true';
/** Version aus der Freigabe (CI), lokal `lokal`. */
export const version = import.meta.env.VITE_VERSION || 'lokal';
/** Voller Commit-Hash aus der CI, lokal leer. */
export const commit = import.meta.env.VITE_COMMIT ?? '';
/** GitHub-Adresse des Repositorys; leer blendet Links auf das Repository aus. */
export const repoUrl = import.meta.env.VITE_REPO_URL ?? '';
