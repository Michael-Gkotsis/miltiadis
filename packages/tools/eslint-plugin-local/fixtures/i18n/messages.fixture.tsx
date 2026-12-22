// @path packages/app/src/renderer/widgets/example/ui/example.tsx
// Fixture of the message catalogue rules (STD-I18N-01, -02; STD-TEST-16).
declare const t: (key: string) => string;
declare const i18n: { t: (key: string) => string };
declare const Panel: (props: { title: string; tone: string; className: string }) => null;
declare const kind: string;
declare const isOpen: boolean;

// The text of an element.
export const Text = () =>
  // @fails i18next/no-literal-string
  <p>Plan the move</p>;

// An attribute that a person reads.
export const Named = () =>
  // @fails i18next/no-literal-string
  <div aria-label="Map" />;

// A text prop of a component.
export const Titled = () =>
  // @fails i18next/no-literal-string
  <Panel title="Orders" tone="info" className="wide" />;

export const Versioned = ({ version }: { readonly version: string }) => (
  <p>
    {
      // @fails i18next/no-literal-string
      `Version ${version}`
    }
  </p>
);

export const Translated = ({ name }: { readonly name: string }) => (
  <div role="status" aria-label={t('panel.label')} className="wide">
    <Panel title={i18n.t('panel.title')} tone="info" className="wide" />
    {name} · {t('panel.text')}
  </div>
);

// @fails local/static-message-key built
export const Built = () => t(`order.${kind}`);

// @fails local/static-message-key built
export const Passed = () => i18n.t(kind);

export const Chosen = () => t(isOpen ? 'panel.open' : 'panel.closed');
