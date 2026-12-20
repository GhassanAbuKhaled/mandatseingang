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
  // Frozen copy: callers can neither change the matrix later nor through returned arrays.
  const frozen: Record<string, readonly Role[]> = Object.freeze(
    Object.fromEntries(
      Object.entries(matrix).map(([action, roles]) => [action, Object.freeze([...roles])]),
    ),
  );
  const lookup = (action: A): readonly Role[] | undefined =>
    Object.hasOwn(frozen, action) ? frozen[action] : undefined;
  return {
    can: (user, action) => (user ? (lookup(action)?.includes(user.role) ?? false) : false),
    actions: Object.freeze(Object.keys(frozen)) as readonly A[],
    rolesFor: (action) => lookup(action) ?? [],
  };
}
