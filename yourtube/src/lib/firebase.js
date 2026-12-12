// Import the functions you need from the SDKs you need
import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
} from "firebase/auth";

// Web app's Firebase configuration (yourtube-aedab)
const firebaseConfig = {
  apiKey: "AIzaSyAMZUdCcGMQaDc24Gjke2pB43mSy6-Aj6g",
  authDomain: "yourtube-aedab.firebaseapp.com",
  projectId: "yourtube-aedab",
  storageBucket: "yourtube-aedab.firebasestorage.app",
  messagingSenderId: "189338902088",
  appId: "1:189338902088:web:dbde30b6fb744053ec427d",
  measurementId: "G-5MZX38KYSX",
};

// Initialize Firebase safely (singleton pattern prevents Next.js re-init errors)
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();

export { app, auth, provider, RecaptchaVerifier, signInWithPhoneNumber };
