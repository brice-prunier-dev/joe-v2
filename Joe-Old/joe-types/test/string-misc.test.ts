import {JoeLogger} from "joe-fx";
import {t} from "../src/index";

describe('Miscelaneaous string type tests', () => {
    beforeEach(() => {
        JoeLogger.isProd = true;
    });

    it('Validate name as "GOING"', () => {
        const value = t.string.name;
        const result = value.validate("GOING​");
        expect(result.isValid()).toBeTruthy();
    });
    it('Validate name as "ŚWIERCZYŃSKI1"', () => {
        const value = t.string.name;
        const result = value.validate('ŚWIERCZYŃSKI');
        expect(result.isValid()).toBeTruthy();
    });
    it('Validate name as "Ś\'WIERCZYŃSKI.1"', () => {
        const value = t.string.name;
        const result = value.validate("Ś'WIERCZYŃSKI.1");
        expect(result.isValid()).toBeTruthy();
    });

    it('Validate name as "1ŚWIERCZYŃSKI1"', () => {
        const value = t.string.name;
        const result = value.validate('1ŚWIERCZYŃSKI');
        expect(result.isValid()).toBeTruthy();
    });

    it('Validate name as "Θ"', () => {
        const value = t.string.name;
        const result = value.validate('Θ');
        expect(result.isValid()).toBeTruthy();
    });
    

    it('Validate slug as "d12-gk1211"', () => {
        const value = t.string.slug;
        const result = value.validate('d12-gk1211');
        expect(result.isValid()).toBeTruthy();
    });

    it('Invalidate slug "D12/gk1211"', () => {
        const value = t.string.slug;
        const result = value.validate('D12/gk1211');
        expect(result.withError()).toBeTruthy();
    });

    it('Invalidate slug "d12#gk1211"', () => {
        const value = t.string.slug;
        const result = value.validate('d12#gk1211');
        expect(result.withError()).toBeTruthy();
    });

    it('Invalidate slug "d12 gk1211"', () => {
        const value = t.string.slug;
        const result = value.validate('d12 gk1211');
        expect(result.withError()).toBeTruthy();
    });

    it('Validate token "D12_Gk1211"', () => {
        const value = t.string.token;
        const result = value.validate('D12_Gk1211');
        expect(result.isValid()).toBeTruthy();
    });

    it('Invalidate token "D12/Gk1211"', () => {
        const value = t.string.token;
        const result = value.validate('D12/Gk1211');
        expect(result.withError()).toBeTruthy();
    });

    it('Invalidate token "D12 Gk1211"', () => {
        const value = t.string.token;
        const result = value.validate('D12 Gk1211');
        expect(result.withError()).toBeTruthy();
    });

    it('Validate token2 "GSY\\BS5424"', () => {
        const value = t.string.token2;
        const result = value.validate('GSY\\BS5424');
        JoeLogger.debug(result)
        expect(result.isValid()).toBeTruthy();
    });
    it('Validate token2 "GSY\BS5424"', () => {
        const value = t.string.token2;
        const result = value.validate('GSY\BS5424');
        JoeLogger.debug(result)
        expect(result.isValid()).toBeTruthy();
    });

    it('Validate token2 "$>accounts>(prod)"', () => {
        const value = t.string.token2;
        const result = value.validate('$>accounts>(prod)');
        JoeLogger.debug(result)
        expect(result.isValid()).toBeTruthy();
    });



    it('Validate token2 "accounts/prod/test"', () => {
        const value = t.string.token2;
        const result = value.validate('accounts/prod/test');
        JoeLogger.debug(result)
        expect(result.isValid()).toBeTruthy();
    });

    it('Validate token2 "$>accounts>(_?_)', () => {
        const value = t.string.token2;
        const result = value.validate('$>accounts>(_?_)');
        JoeLogger.debug(result)
        expect(result.isValid()).toBeTruthy();
    });


    it('Validate token2 "D12:Gk1211"', () => {
        const value = t.string.token2;
        const result = value.validate('D12:GK1211');
        expect(result.isValid()).toBeTruthy();
    });

    it('Validate token2  "D12#Gk12:11"', () => {
        const value = t.string.token2;
        const result = value.validate('D12#GK12:11');
        expect(result.isValid()).toBeTruthy();
    });

    it('Invalidate token2 "D12\\GK1:211"', () => {
        const value = t.string.token2;
        const result = value.validate('D12\\GK1');
        expect(result.isValid()).toBeTruthy();
    });

    it('Invalidate token2 "D12 GK1$211"', () => {
        const value = t.string.token2;
        const result = value.validate('D12 GK1$211');
        expect(result.isValid()).toBeTruthy();
    });

    it('Validate name "D12 GK1"', () => {
        const value = t.string.name;
        const result = value.validate('D12 GK1');
        expect(result.isValid()).toBeTruthy();
    });

    it('Validate name "D12 (GK12-11)"', () => {
        const value = t.string.name;
        const result = value.validate('D12 GK1');
        expect(result.isValid()).toBeTruthy();
    });
});