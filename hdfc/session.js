import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.10.0/firebase-app.js';
import {getAuth,setPersistence,inMemoryPersistence,GoogleAuthProvider,signInWithPopup,signOut} from 'https://www.gstatic.com/firebasejs/12.10.0/firebase-auth.js';
import * as api from 'https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js';
import {ledger} from './ledger.js';
import {config} from './config.js';
const app=initializeApp(config,location.pathname.match(/\/sales(?:\.html)?\/?$/)?'azp-owner-memory':'azp-issuer-v1');
const db=api.getFirestore(app);
export const store=ledger(db,api);
export const isTest=true;
export const paymentOrigin='https://atozpackersmovers.in';
export const watch=(key,show,fail)=>api.onSnapshot(api.doc(db,'azpDue',key),{includeMetadataChanges:true},
  snap=>snap.metadata.fromCache||snap.metadata.hasPendingWrites?fail():show(snap.data()),fail);
export async function issuer(){
  if (!office?.currentUser) throw Error('Sign in as owner.');
  return office.currentUser.uid;
}
let office;
export async function prepareOffice(){
  office=getAuth(app);
  await setPersistence(office,inMemoryPersistence);
  if(office.currentUser)await signOut(office);
}
export async function login(){
  const provider=new GoogleAuthProvider();
  provider.setCustomParameters({prompt:'select_account'});
  return (await signInWithPopup(office,provider)).user.uid;
}
export const logout=()=>signOut(office);
