import { getApps as getCurrentApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getFunctions } from "firebase/functions";
import firebaseConfig from "~/common/firebaseConfig";
import { FUNCTIONS_REGION } from "@m-visioning/core/util/functions-config";

const FIREBASE_NAME = "default-firebase";

const getApp = () =>
  getCurrentApps().find(a => a.name === FIREBASE_NAME) ||
  initializeApp(firebaseConfig, FIREBASE_NAME);

export const firebaseAuth = () => getAuth(getApp());
export const firebaseFunctions = () => getFunctions(getApp(), FUNCTIONS_REGION);
export const firebaseStorage = () => getStorage(getApp());
export const firebaseFirestore = () => getFirestore(getApp());
