// ────────────────────────────────────────────────────────────────────────────────
import { writePath, readPath } from 'joe-fx';
// ────────────────────────────────────────────────────────────────────────────────

// ────────────────────────────────────────────────────────────────────────────────
export const NO_REV = '_';

export abstract class IamApiStore<T> {
    public readonly = false;

    public readDocId(doc: any): string | number | undefined {
        return readPath<string|number>(doc, this.idname);
    }

    public readDocRevision(doc: any): string | number | undefined {
        return this.revname !== NO_REV
            ? readPath<string|number>(doc, this.revname)
            : '';
    }

    public syncDocIdentity(source: any, doc: any): void {
        writePath(doc, this.idname, this.readDocId(source));
        if (this.revname !== NO_REV) {
            writePath(doc, this.revname, this.readDocRevision(source));
        }
    }

    constructor(public idname: string, public revname: string = NO_REV) {}

   

}

// ────────────────────────────────────────────────────────────────────────────────
