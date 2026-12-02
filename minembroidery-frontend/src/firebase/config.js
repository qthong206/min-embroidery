import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

const firebaseConfig = {
    apiKey: "AIzaSyAcMeQROyWH5O40E4-VReoK9EY4h73D_64",
    authDomain: "min-embroidery.firebaseapp.com",
    projectId: "min-embroidery",
    storageBucket: "min-embroidery.firebasestorage.app",
    messagingSenderId: "856364544529",
    appId: "1:856364544529:web:d50c2f2de6af4071e0f7b0"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();