import { PATH_NEXT, PATH_ROOT, type ElementType, type IElementInfo } from '@joe/core';

/** Minimal `IElementInfo` (the real one is a views class, spec-005). */
export type FakeInfo = IElementInfo & { released: number; parentInfo?: FakeInfo };

/** Build a fake element type: `title`, plus an optional index builder and default value. */
export function fakeType(
  title: string,
  extra: Partial<Record<'buildIndexObjFromSelectorValue' | 'defaultValue', unknown>> = {},
): ElementType {
  return { title, type: 'object', ...extra } as unknown as ElementType;
}

/** Fake info factory: the path is the parent path followed by `selector`. */
export function fakeInfo(
  obj: object,
  type: ElementType,
  parent?: FakeInfo,
  selector = PATH_ROOT,
): FakeInfo {
  const info = {
    obj,
    type,
    released: 0,
    parentInfo: parent,
    get parent() {
      return this.parentInfo;
    },
    get path() {
      return parent === undefined ? PATH_ROOT : parent.path + PATH_NEXT + selector;
    },
    root(): IElementInfo {
      return parent === undefined ? (info as unknown as IElementInfo) : parent.root();
    },
    release() {
      info.released++;
    },
    unsetParent() {
      info.parentInfo = undefined;
      return info;
    },
  };
  return info as unknown as FakeInfo;
}
