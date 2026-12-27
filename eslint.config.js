import tseslint from 'typescript-eslint';
import vuePlugin from 'eslint-plugin-vue';
import oxlintPlugin from 'eslint-plugin-oxlint';
import globals from 'globals';

export default tseslint.config(
  // Базовые правила TypeScript
  ...tseslint.configs.recommended,

  // Vue plugin recommended rules
  ...vuePlugin.configs['flat/recommended'],

  // Глобальные переменные браузера, Node.js и Vitest
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.vitest,
      },
    },
  },

  // Vue SFC файлы
  {
    files: ['**/*.vue'],
    languageOptions: {
      parser: vuePlugin.parser,
      parserOptions: {
        parser: tseslint.parser,
        ecmaVersion: 2022,
        sourceType: 'module',
      },
    },
    rules: {
      // Отключаем правила форматирования — за стиль отвечает Oxfmt
      'vue/html-self-closing': 'off',
      'vue/html-indent': 'off',
      'vue/singleline-html-element-content-newline': 'off',
      'vue/multiline-html-element-content-newline': 'off',
      'vue/max-attributes-per-line': 'off',
      'vue/html-quotes': 'off',
      'vue/html-end-tags': 'off',
      'vue/html-closing-bracket-newline': 'off',
      'vue/html-closing-bracket-spacing': 'off',
      'vue/attribute-hyphenation': 'off',
      'vue/attribute-order': 'off',
      'vue/block-order': 'off',
      'vue/component-definition-name-casing': 'off',
      'vue/component-options-order': 'off',
      'vue/component-tags-order': 'off',
      'vue/custom-event-name-casing': 'off',
      'vue/html-button-has-type': 'off',
      'vue/html-comment-content-newline': 'off',
      'vue/html-comment-content-spacing': 'off',
      'vue/html-comment-indent': 'off',
      'vue/new-line-between-multi-line-property': 'off',
      'vue/one-component-per-file': 'off',
      'vue/padding-line-between-blocks': 'off',
      'vue/padding-line-between-tags': 'off',
      'vue/script-indent': 'off',
      'vue/style-indent': 'off',
      'vue/template-casing': 'off',
      // Отключаем TS правила, дублирующие Oxlint
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },

  // oxlint config — в самом конце
  ...oxlintPlugin.configs['flat/recommended'],

  // Игнорируемые директории и файлы
  {
    ignores: ['dist/**', 'node_modules/**', 'eslint.config.js', 'scripts/bundle-worker.cjs'],
  },
);
