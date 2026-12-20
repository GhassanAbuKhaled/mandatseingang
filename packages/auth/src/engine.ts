import type { Role } from './roles.ts';

export interface Policy<A extends string> {
  can(user: { role: Role } | null | undefined, action: A): boolean;
  actions: readonly A[];
  rolesFor(action: A): readonly Role[];
}

export function definePolicy<const M extends Record<string, readonly Role[]>>(
  matrix: M,
): Policy<keyof M & string> {
  type A = keyof M & string;
  const lookup = (action: A): readonly Role[] | undefined =>
    Object.hasOwn(matrix, action) ? matrix[action] : undefined;
  return {
    can: (user, action) => (user ? (lookup(action)?.includes(user.role) ?? false) : false),
    actions: Object.keys(matrix) as A[],
    rolesFor: (action) => lookup(action) ?? [],
  };
}
