module.exports = {
  default: {
    require: ['features/step_definitions/**/*.ts'],
    requireModule: ['ts-node/register', 'tsconfig-paths/register'],
    format: ['progress-bar', 'summary'],
    paths: ['features/**/*.feature'],
  },
};
