import 'i18next';
import type { EN } from './resources.ts';
import type { EN_WORKSPACE } from './resources-workspace.ts';

// The keys are typed from the English files, so a key that no file holds does not compile (STD-I18N-02).
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'shell';
    resources: typeof EN & typeof EN_WORKSPACE;
    // Messages are ICU, not i18next's `{{name}}`; a type-only switch.
    parseInterpolation: false;
  }
}
