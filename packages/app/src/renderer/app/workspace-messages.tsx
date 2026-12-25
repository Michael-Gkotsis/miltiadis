import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { addWorkspaceMessages } from '@/shared/i18n/index.ts';

/** Its children find the messages of the parts round the map, which came with the same chunk. */
export function WorkspaceMessages({ children }: { readonly children: ReactNode }) {
  const { i18n } = useTranslation();
  // Before the first of them is rendered; a second time changes nothing.
  useState(() => {
    addWorkspaceMessages(i18n);
  });
  return children;
}
