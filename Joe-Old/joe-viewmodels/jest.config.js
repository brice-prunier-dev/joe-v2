module.exports = {
    preset: 'jest-preset-angular',
    testMatch: ['<rootDir>/test/*.test.ts'],
    collectCoverage: true,
    coverageReporters: ['html', 'text', 'text-summary', 'cobertura'],
    coverageDirectory: '../../coverage/joe-viewmodels',
    // moduleNameMapper: {
    //     'joe-fx': '<rootDir>/../../dist/joe-fx/esm2022/index.mjs',
    //     'joe-types': '<rootDir>/../../dist/joe-types/esm2022/index.mjs',
    //     'joe-models': '<rootDir>/../../dist/joe-models/esm2022/index.mjs',
    // },
    moduleNameMapper: {
        'joe-fx': ['<rootDir>/../joe-fx/src/index.ts'],
        'joe-types': ['<rootDir>/../joe-types/src/index.ts'],
        'joe-models': ['<rootDir>/../joe-models/src/index.ts'],
    },
   
    
    roots: ['<rootDir>', '<rootDir>/test/'],
    verbose: true,
    reporters: [
        'default',
        [
            'jest-junit',
            {
                outputDirectory: 'test_results',
                outputName: 'joe_viewmodels_results.xml',
            },
        ],
    ],

};
