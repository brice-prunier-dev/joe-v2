const { TsJestCompiler } = require("ts-jest");

module.exports = {
  preset: 'jest-preset-angular',
  testMatch: ['<rootDir>/test/*.test.ts'],
  collectCoverage: true,
  coverageReporters: ['html', 'text', 'text-summary', 'cobertura'],
  coverageDirectory: '../../coverage/joe-models',
  moduleNameMapper: {
      'joe-fx': '<rootDir>/../joe-fx/src/index.ts',
      'joe-types': '<rootDir>/../joe-types/src/index.ts',
  },
  roots: ['<rootDir>/test/'],
  setupFilesAfterEnv: ['<rootDir>/setup-jest.js'],
  verbose: true,
  
  reporters: [
        'default',
        [
            'jest-junit',
            {
                outputDirectory: 'test_results',
                outputName: 'joe_models_results.xml',
            },
        ],
    ],
};
