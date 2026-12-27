import { createContext } from 'react';
// which player a drawing belongs to (skiaView.tsx gives it the canvas that already knows its pictures)
export const DrawFor = createContext('page');
