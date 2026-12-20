export interface RepoLinks {
  dokumentation: string;
  checkliste: string;
  reviewProtokoll: string;
  commit(sha: string): string;
}

/** Links auf das Repository auf GitHub, `null` ohne Adresse (dann werden sie ausgeblendet). */
export function repoLinks(repoUrl: string): RepoLinks | null {
  const base = repoUrl.trim().replace(/\/+$/, '');
  if (!base) return null;
  return {
    dokumentation: `${base}#readme`,
    checkliste: `${base}/blob/main/docs/prototyp-zu-produktion.md`,
    reviewProtokoll: `${base}/blob/main/docs/review-protokoll.md`,
    commit: (sha) => `${base}/commit/${sha}`,
  };
}

export const kurzerCommit = (sha: string) => sha.slice(0, 7);
