/**
 * Compile-time assertion helpers.
 *
 * Type contracts are verified by the `typecheck` target (Playwright transpiles the tests without
 * type-checking them): an assertion that does not hold, or an unused `@ts-expect-error`, fails `typecheck`.
 */

/** `true` when `A` and `B` are identical types. */
export type Equals<A, B> =
  (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;

/** Compiles only when `T` is `true`. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function assertType<T extends true>(): void {
  return;
}

/** Compiles only when `value` is assignable to `T`. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function accepts<T>(value: T): void {
  return;
}
