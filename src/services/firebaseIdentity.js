import { browserSessionPersistence, setPersistence, signInWithPopup, signOut } from "firebase/auth";
import { auth, googleProvider } from "../firebase/config";
import { createGoogleIdentity } from "./googleAuth";

export const firebaseIdentity = createGoogleIdentity({
  prepare: () => setPersistence(auth, browserSessionPersistence),
  popup: () => signInWithPopup(auth, googleProvider),
  signOut: () => signOut(auth),
});
