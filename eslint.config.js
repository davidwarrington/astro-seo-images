import { typescript } from '@davidwarrington/eslint-config';
import { preventAbbreviationsConfig as noAbbreviationsConfig } from '@davidwarrington/eslint-config/rule-configs/prevent-abbreviations';
import { defineConfig } from 'eslint/config';

export default defineConfig(
  typescript,

  {
    name: 'overrides',
    rules: {
      'unicorn/prevent-abbreviations': 'off',
      'unicorn/name-replacements': ['error', noAbbreviationsConfig],
      'unicorn/no-for-each': 'off',
    },
  },

  {
    ignores: ['dist'],
  },
);
