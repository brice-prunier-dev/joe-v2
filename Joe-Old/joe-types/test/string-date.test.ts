import {JoeLogger} from "joe-fx";
import {t} from "../src/index";

describe('Joe-Types t.string.datetime_iso', () => {
    beforeEach(() => {
        JoeLogger.isProd = true;
    });

    it('Validate "2020-01-01T01:01:01"', () => {
        const isoType = t.string.datetime_iso;
        const result = isoType.validate('2020-01-01T01:01:01');
        expect(result.isValid()).toBeTruthy();
    });

    it('Validate "2020-01-01t1:01:01"', () => {
        const isoType = t.string.datetime_iso;
        const result = isoType.validate('2020-01-01t01:01:01');
        expect(result.isValid()).toBeTruthy();
    });

    it('Validate "2020-01-01t1:01:01.5Z"', () => {
        const isoType = t.string.datetime_iso;
        const result = isoType.validate('2020-01-01t01:01:01.5Z');
        expect(result.isValid()).toBeTruthy();
    });

    it('Validate "2020-01-01T1:01:01Z"', () => {
        const isoType = t.string.datetime_iso;
        const result = isoType.validate('2020-01-01T01:01:01Z');
        expect(result.isValid()).toBeTruthy();
    });

    it('Invalidate "2020-01-01 01:01:01 as ISO (with T)"', () => {
        const isoType = t.string.datetime_iso;
        const result = isoType.validate('2020-01-01 01:01:01');
        expect(result.withError()).toBeTruthy();
    });

    it('Validate iso "2021-06-17T16:57:54.6486911+02:00"', () => {
        const isoType = t.string.datetime_iso;
        const result = isoType.validate('2021-06-17T16:57:54.6486911+02:00');
        expect(result.isValid()).toBeTruthy();
    });

    it('Reject iso "2020-01-01T35:01:01" (35 is not a valid hour)', () => {
        const isoType = t.string.datetime_iso;
        const result = isoType.validate('2020-01-01T35:01:01');
        expect(result.withError()).toBeTruthy();
    });

    it('Validate iso2 "2019-12-05 11:29:51"', () => {
        const isoType = t.string.datetime_iso2;
        const result = isoType.validate('2019-12-05 11:29:51');
        expect(result.isValid()).toBeTruthy();
    });

    it('Validate iso2 "2019-12-05 11:29:51Z"', () => {
        const isoType2 = t.string.datetime_iso2;
        const result = isoType2.validate('2019-12-05 11:29:51Z');
        expect(result.isValid()).toBeTruthy();
    });

    it('Reject iso2 "2020-01-01 35:01:01"', () => {
        const isoType = t.string.datetime_iso2;
        const result = isoType.validate('2020-01-01 35:01:01');
        expect(result.withError()).toBeTruthy();
    });
    it('Validate iso2 "2019-12-05 11:29:51.140Z"', () => {
        const isoType2 = t.string.datetime_iso2;
        const result = isoType2.validate('2019-12-05 11:29:51.140Z');
        expect(result.isValid()).toBeTruthy();
    });

    it('Validate iso2 "2019-12-05 11:29:51.5Z"', () => {
        const isoType2 = t.string.datetime_iso2;
        const result = isoType2.validate('2019-12-05 11:29:51.5Z');
        expect(result.isValid()).toBeTruthy();
    });

    it('Reject iso2 "2019-52-05 11:29:51.145Z"', () => {
        const isoType2 = t.string.datetime_iso2;
        const result = isoType2.validate('2019-52-05 11:29:51.145Z');
        expect(result.withError()).toBeTruthy();
    });






});