import {isJsObject, asString, isFunction} from 'joe-fx';
import {Subscribable} from 'rxjs';

export function isPromise<T = any>(obj: any): obj is Promise<T> {
    // allow any Promise/A+ compliant thenable.
    // It's up to the caller to ensure that obj.then conforms to the spec
    return !!obj && typeof obj.then === 'function';
}

/**
 * Determine if the argument is a Subscribable
 */
export function isSubscribable(obj: any | Subscribable<any>): obj is Subscribable<any> {
    return !!obj && typeof obj.subscribe === 'function';
}

const VALIDITY_OFFSET = 1;
export function nextValidityDate(): Date {
    const now = new Date();
    now.setMinutes(now.getMinutes() + VALIDITY_OFFSET);
    return now;
}