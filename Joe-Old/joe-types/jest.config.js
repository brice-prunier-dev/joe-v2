/** @type {import('jest').Config} */
module.exports = {
    preset: "jest-preset-angular",
    roots: ['<rootDir>/test'],
    testMatch: ['<rootDir>/test/*.test.ts'],
    collectCoverage: true,
    coverageReporters: ['html', 'text', 'text-summary', 'cobertura'],
    coverageDirectory: '../../coverage/joe-types',
    moduleNameMapper: {
        'joe-fx': '<rootDir>/../joe-fx/src',
    },
    verbose: true,
    reporters: [
        'default',
        [
            'jest-junit',
            {
                outputDirectory: 'test_results',
                outputName: 'joe_types_results.xml',
            },
        ],
    ],
};
