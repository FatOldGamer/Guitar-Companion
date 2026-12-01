module.exports = {
  forbidden: [
    { name: 'geen-cyclische-imports', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'kern-importeert-geen-adapters',
      severity: 'error',
      from: { path: '^src/core/' },
      to: { path: '^(?:src/(?!core/)|desktop/|tests/|scripts/)' },
    },
    {
      name: 'kern-zonder-externe-runtime',
      severity: 'error',
      from: { path: '^src/core/' },
      to: { dependencyTypes: ['npm', 'npm-dev', 'core'] },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: 'node_modules',
    tsConfig: { fileName: 'tsconfig.json' },
  },
};
