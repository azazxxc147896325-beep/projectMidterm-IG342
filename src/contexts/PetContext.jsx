/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { subscribePet } from "../services/pets";
import { DEFAULT_PET } from "../utils/petModel";

const PetContext = createContext({ model: DEFAULT_PET, custom: false, loading: false, error: null });

export function PetProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [selection, setSelection] = useState(null);
  useEffect(() => {
    if (!userId) return;
    return subscribePet(userId,
      (model) => setSelection({ userId, model: model || DEFAULT_PET, custom: !!model, loading: false, error: null }),
      (error) => setSelection((previous) => ({
        ...(previous?.userId === userId ? previous : { userId, model: DEFAULT_PET, custom: false }), loading: false, error,
      })),
    );
  }, [userId]);
  const value = selection?.userId === userId ? selection : { model: DEFAULT_PET, custom: false, loading: !!userId, error: null };
  const previewAnimation = (animation) => {
    if (selection?.userId !== userId || !selection?.custom || !selection.model.animations?.includes(animation)) return () => {};
    const previous = selection;
    const preview = { ...selection, model: { ...selection.model, animation } };
    setSelection(preview);
    // Never overwrite a newer cloud update when a pending save fails.
    return () => setSelection((current) => current === preview ? previous : current);
  };
  return <PetContext.Provider value={{ ...value, previewAnimation }}>{children}</PetContext.Provider>;
}

export const usePet = () => useContext(PetContext);
