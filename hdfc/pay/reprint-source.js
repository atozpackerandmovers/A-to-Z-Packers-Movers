// Keep owner credentials out of the anonymous quotation app and the Sales session.
// Reads use the same server-side access checks as Sales. Never persist a login.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.10.0/firebase-app.js';
import {initializeAuth,inMemoryPersistence,GoogleAuthProvider,signInWithPopup,
  browserPopupRedirectResolver,signOut} from 'https://www.gstatic.com/firebasejs/12.10.0/firebase-auth.js';
import {getFirestore,doc,getDocFromServer} from 'https://www.gstatic.com/firebasejs/12.10.0/firebase-firestore.js';
import {config} from '../config.js';

const app=initializeApp(config,'azp-readonly-pdf');
const auth=initializeAuth(app,{persistence:inMemoryPersistence,popupRedirectResolver:browserPopupRedirectResolver});
const db=getFirestore(app);
const provider=new GoogleAuthProvider();
provider.setCustomParameters({prompt:'select_account'});

export async function asOwner(work) {
  await signInWithPopup(auth,provider);
  try {
    return await work(async (collection,id) => {
      const snap=await getDocFromServer(doc(db,collection,id));
      if(snap.metadata.fromCache || snap.metadata.hasPendingWrites) throw Error('Unverified data');
      return snap.data();
    });
  } finally {
    await signOut(auth);
  }
}
