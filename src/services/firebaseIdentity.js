import { browserSessionPersistence, setPersistence, signInWithPopup, signOut } from "firebase/auth";
import { auth, googleProvider } from "../firebase/config";
import { createGoogleIdentity, prepareGoogleAccountSelection } from "./googleAuth";

export const firebaseIdentity = createGoogleIdentity({
  prepare: () => prepareGoogleAccountSelection({
    provider: googleProvider,
    persist: () => setPersistence(auth, browserSessionPersistence),
  }),
  popup: () => signInWithPopup(auth, googleProvider),
  signOut: () => signOut(auth),
});
