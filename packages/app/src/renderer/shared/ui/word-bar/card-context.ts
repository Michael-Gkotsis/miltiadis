import { createContext } from 'react';

/** Closes the card that a row or a tile stands in; nothing outside a card. */
export const CardContext = createContext<() => void>(() => undefined);
