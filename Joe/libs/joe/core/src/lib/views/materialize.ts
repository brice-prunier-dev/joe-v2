/**
 * View materializer (plan-005 V7, V8, V9): the single place where views are built from types.
 * Replaces `readAsView`, `assignNewViews`, `ArrayViewFactory.Create`, `MapViewFactory.Create` and
 * the `$newChild` switches of `joe-fx`.
 */
import { PATH_ROOT, PATH_UNASSIGNED } from '../common/constants.js';
import { isBlank, isObject } from '../common/guards.js';
import { isPrepared, isViewElement } from '../common/metadata.js';
import type {
  ElementType,
  IArrayType,
  IMapType,
  IObjectType,
  IPropertyHandler,
  IViewElement,
  ViewConstructor,
} from '../common/types/index.js';
import { assertDeclared, installAccessors } from './accessors.js';
import { SET_PARENT } from './internal.js';
import { ListView } from './list-view.js';
import { MapView } from './map-view.js';
import { ObjectView } from './object-view.js';
import type { ViewBase, ViewType } from './view-base.js';

/** Generic view classes, by type (types without `viewctor`). */
const genericViews = new WeakMap<object, ViewConstructor>();

function genericView(type: ViewType): ViewConstructor {
  let View = genericViews.get(type);
  if (View === undefined) {
    switch (type.type) {
      case 'object':
        View = class extends ObjectView {
          constructor(data?: unknown, parent?: IViewElement) {
            super(type as IObjectType, data, parent);
          }
        };
        break;
      case 'array':
        View = class extends ListView {
          constructor(data?: unknown, parent?: IViewElement) {
            super(type as IArrayType, data as unknown[] | undefined, parent);
          }
        };
        break;
      case 'map':
        View = class extends MapView {
          constructor(data?: unknown, parent?: IViewElement) {
            super(type as IMapType, data as Record<string, unknown> | undefined, parent);
          }
        };
        break;
    }
    Object.defineProperty(View, 'name', { value: `${type.title}View` });
    genericViews.set(type, View);
  }
  return View;
}

/** View class of a (resolved) element type: its `viewctor`, otherwise a generic view. */
export function viewClassOf(type: ViewType): ViewConstructor {
  return type.viewctor ?? genericView(type);
}

/**
 * Register the view class of an object, array or map type (V7): `type.viewctor = View`, and the
 * property accessors of an object view are installed on its prototype (V6).
 *
 * @example
 * defineView(AddressType, AddressView);
 */
export function defineView<V extends IViewElement>(
  type: IObjectType<any> | IArrayType | IMapType, // eslint-disable-line @typescript-eslint/no-explicit-any
  View: ViewConstructor<V>,
): void {
  type.viewctor = View as unknown as ViewConstructor;
  if (type.type === 'object') {
    installAccessors(View.prototype, ObjectView.prototype, Object.keys(type.allProperties));
  }
}

/**
 * Build the view of an element.
 *
 * - `data` is prepared (under `parent` at `selector` when given) and becomes the view source;
 *   a blank `data` is replaced by the default value of the type,
 * - a polymorphic type builds the view of the resolved variant,
 * - a view given as `data` is returned as is (attached to `parent`).
 */
export function createView<V extends IViewElement = IViewElement>(
  type: ElementType,
  data?: unknown,
  parent?: IViewElement,
  selector: string = parent === undefined ? PATH_ROOT : PATH_UNASSIGNED,
): V {
  if (isViewElement(data)) {
    if (parent !== undefined) {
      (data as unknown as ViewBase)[SET_PARENT](parent, selector);
    }
    return data as V;
  }
  const source = isBlank(data) ? type.defaultValue() : data;
  if (!isObject(source)) {
    throw new Error(`${type.title}: cannot build a view of a ${typeof source} value.`);
  }
  if (parent !== undefined || !isPrepared(source)) {
    type.prepare(source, parent, selector);
  }
  const concrete = (type.type === 'xobject' ? type.resolve(source) : type) as ViewType;
  const View = viewClassOf(concrete);
  const view = new View(source, parent, concrete) as V;
  if (concrete.type === 'object') {
    assertDeclared(view, Object.keys(concrete.allProperties));
  }
  if (parent !== undefined) {
    (view as unknown as ViewBase)[SET_PARENT](parent, selector);
  }
  return view;
}

/**
 * Value of a member read by a view (V9): a scalar as is, an element as a child view.
 * A blank element gets a default child view when it is required, otherwise it reads `undefined`.
 */
export function readChild(
  handler: IPropertyHandler<unknown> | undefined,
  value: unknown,
  parent: IViewElement,
  selector: string,
): unknown {
  if (handler === undefined || handler.kind === 'scalar') {
    return value;
  }
  if (isBlank(value)) {
    return handler.required ? createView(handler.def as ElementType, undefined, parent, selector) : undefined;
  }
  return createView(handler.def as ElementType, value, parent, selector);
}

/**
 * New detached child view of `handler` (the view is switched to edit mode silently, so that it
 * is committed with the container it is added to).
 */
export function newChildView<U extends IViewElement>(
  handler: IPropertyHandler<unknown> | undefined,
  initData: unknown,
  title: string,
): U {
  if (handler === undefined || handler.kind === 'scalar') {
    throw new Error(`${title}: no child view for a scalar member.`);
  }
  const data = isBlank(initData) ? handler.defaultValue() : initData;
  const view = createView<U>(handler.def as ElementType, data);
  (view as unknown as ViewBase)[SET_PARENT](undefined);
  view.$edit(false, false);
  return view;
}
