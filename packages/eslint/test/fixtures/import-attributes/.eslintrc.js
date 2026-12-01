module.exports = {
  root: true,
  ignorePatterns: process.env.NODE_ENV === 'test' ? [] : ['**/*.js'],
  parserOptions: {
    ecmaVersion: 2020,
    sourceType: 'module'
  },
  rules: {
    'no-alert': 2
  }
};
