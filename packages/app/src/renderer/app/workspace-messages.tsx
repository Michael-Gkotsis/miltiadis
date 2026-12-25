import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { createGuideDoor, GuideDoorProvider } from '@/shared/guide-door/index.ts';
import { addWorkspaceMessages } from '@/shared/i18n/index.ts';

/** The one door into the guide of this window: the parts round the map are trees of their own that share it. */
const door = createGuideDoor();

/** Its children find what came with the chunk of the parts round the map: their messages, and the guide. */
export function WorkspaceMessages({ children }: { readonly children: ReactNode }) {
  const { i18n } = useTranslation();
  // Before the first of them is rendered; a second time changes nothing.
  useState(() => {
    addWorkspaceMessages(i18n);
  });
  return <GuideDoorProvider door={door}>{children}</GuideDoorProvider>;
}
