import { createContext, useContext } from 'react';

const NOTHING: readonly string[] = [];
/** What Mo has on, for every place where he is drawn live. */
const Outfit = createContext(NOTHING);
export const OutfitProvider = Outfit.Provider;
export const useOutfit = () => useContext(Outfit);
