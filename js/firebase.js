import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getAuth,
  isSignInWithEmailLink,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithEmailLink,
  signInWithPhoneNumber,
  sendSignInLinkToEmail
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyCJ2KQskok35B0s7i9YkuUAvXgTbpo3n8M",
  authDomain: "stratos-global-edu.firebaseapp.com",
  projectId: "stratos-global-edu",
  storageBucket: "stratos-global-edu.firebasestorage.app",
  messagingSenderId: "624610729269",
  appId: "1:624610729269:web:436da7b3e46a5b7de7c07c",
  measurementId: "G-HYZJ8YM99H"
};

export const app = initializeApp(firebaseConfig, "stratos-portal");
export const auth = getAuth(app);
export const db = getFirestore(app);
let mobileConfirmation = null;
let mobileRecaptcha = null;

export async function beginMobileSignIn(phone, containerId = "phoneAuthRecaptcha") {
  const digits = String(phone ?? "").replace(/\D/g, "");
  const phoneNumber = digits.length === 10 ? `+91${digits}` : digits.startsWith("91") ? `+${digits}` : "";
  if (!/^\+91\d{10}$/.test(phoneNumber)) {
    throw new Error("Enter a valid 10-digit Indian mobile number.");
  }
  const container = document.getElementById(containerId);
  if (!container) throw new Error("Secure mobile verification could not be initialized.");
  if (!mobileRecaptcha) {
    mobileRecaptcha = new RecaptchaVerifier(auth, container, { size: "invisible" });
  }
  mobileConfirmation = await signInWithPhoneNumber(auth, phoneNumber, mobileRecaptcha);
  return phoneNumber;
}

export async function confirmMobileSignIn(code) {
  if (!mobileConfirmation) throw new Error("Request a new verification code first.");
  const verificationCode = String(code ?? "").trim();
  if (!/^\d{6}$/.test(verificationCode)) {
    throw new Error("Enter the 6-digit verification code.");
  }
  const credential = await mobileConfirmation.confirm(verificationCode);
  mobileConfirmation = null;
  return credential.user;
}

export function waitForAuthState() {
  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      resolve(user);
    }, () => {
      unsubscribe();
      resolve(null);
    });
  });
}

export function safePostSignInPath(next) {
  try {
    const target = new URL(next || "/my-internships", window.location.origin);
    const allowedPaths = new Set([
      "/my-internships",
      "/admin",
      "/short-term-internships/",
      "/long-term-internships/",
      "/summer-internships/"
    ]);
    if (target.origin !== window.location.origin
      || !allowedPaths.has(target.pathname)
      || (target.hash && !["#domains", "#application"].includes(target.hash))
      || target.search) return "/my-internships";
    return `${target.pathname}${target.hash}`;
  } catch {
    return "/my-internships";
  }
}

export async function sendPasswordlessLink(email, next = "/my-internships") {
  const safeNext = safePostSignInPath(next);
  await sendSignInLinkToEmail(auth, email, {
    url: `${window.location.origin}/sign-in?next=${encodeURIComponent(safeNext)}`,
    handleCodeInApp: true
  });
  sessionStorage.setItem("stratosSignInEmail", email);
}

export async function completePasswordlessSignIn() {
  if (!isSignInWithEmailLink(auth, window.location.href)) return null;
  let email = sessionStorage.getItem("stratosSignInEmail");
  if (!email) email = window.prompt("Enter your registered email address:");
  if (!email) throw new Error("Email is required to complete sign-in.");
  const credential = await signInWithEmailLink(auth, email, window.location.href);
  sessionStorage.removeItem("stratosSignInEmail");
  return credential.user;
}
