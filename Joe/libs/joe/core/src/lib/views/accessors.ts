/**
 * Property accessors of the object views (plan-005 V6): installed once per view class, on its
 * prototype, instead of being defined on every instance.
 */

/** Prototypes whose accessors are installed. */
const installed = new WeakSet<object>();

type Accessible = { $get(property: string): unknown; $set(property: string, value: unknown): unknown };

/** `name` is defined by `proto` or one of its prototypes (`stop` and above are ignored). */
function definedBelow(proto: object, stop: object, name: string): boolean {
  for (let current: object | null = proto; current !== null && current !== stop; current = Object.getPrototypeOf(current)) {
    if (Object.prototype.hasOwnProperty.call(current, name)) {
      return true;
    }
  }
  return false;
}

/** Define the accessor of each property on `target`; a member defined by the class is kept. */
export function defineAccessors(target: object, stop: object, properties: readonly string[]): void {
  for (const name of properties) {
    if (definedBelow(target, stop, name)) {
      continue;
    }
    Object.defineProperty(target, name, {
      configurable: true,
      enumerable: true,
      get(this: Accessible): unknown {
        return this.$get(name);
      },
      set(this: Accessible, value: unknown): void {
        this.$set(name, value);
      },
    });
  }
}

/** Install the accessors on a view class prototype, once. */
export function installAccessors(proto: object, stop: object, properties: readonly string[]): void {
  if (!installed.has(proto)) {
    installed.add(proto);
    defineAccessors(proto, stop, properties);
  }
}

/**
 * Check that no data property is an own field of the view: a class field declared without
 * `declare` hides the accessor of the prototype.
 */
export function assertDeclared(view: object, properties: readonly string[]): void {
  for (const name of properties) {
    const descriptor = Object.getOwnPropertyDescriptor(view, name);
    if (descriptor !== undefined && descriptor.get === undefined) {
      throw new Error(
        `${view.constructor.name}: "${name}" is a class field that hides the view accessor; declare it with \`declare ${name}\`.`,
      );
    }
  }
}
