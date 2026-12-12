import securityRules from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**', 'node_modules/**', 'src/**', 'server/**', '*.ts', '*.tsx', '*.js'],
  },
  securityRules.configs['flat/recommended'],
];
