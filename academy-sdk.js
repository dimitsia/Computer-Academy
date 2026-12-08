import {initializeApp,getApps} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getFirestore,doc,getDocFromServer,setDoc,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const config={apiKey:'AIzaSyDH1MqXvQ1nLOLI0bsQ4A0AgV6fYnc6mhM',authDomain:'computer-academy-35f19.firebaseapp.com',projectId:'computer-academy-35f19',storageBucket:'computer-academy-35f19.firebasestorage.app',messagingSenderId:'956591709086',appId:'1:956591709086:web:8ce6915e88cdd190c7548f'};

export async function connect(appId,onEnd){
 const app=getApps().find(a=>a.name==='[DEFAULT]')||initializeApp(config);
 const auth=getAuth(app);
 await auth.authStateReady();
 const user=auth.currentUser;
 if(!user)throw Error('Δεν βρέθηκε μαθητική σύνδεση. Επίστρεψε στην Computer Academy και συνδέσου με Student ID και κωδικό.');
 const db=getFirestore(app);
 const studentSnap=await getDocFromServer(doc(db,'students',user.uid));
 if(!studentSnap.exists()||studentSnap.data().active!==true)throw Error('Ο μαθητικός λογαριασμός δεν είναι ενεργός. Επικοινώνησε με τον εκπαιδευτικό.');
 const student=studentSnap.data();
 const appSnap=await getDocFromServer(doc(db,'apps',appId));
 if(!appSnap.exists()||appSnap.data().active!==true||!Array.isArray(appSnap.data().classes)||!appSnap.data().classes.includes(student.class))throw Error('Η εφαρμογή δεν είναι διαθέσιμη για το τμήμα σου.');
 const progress=doc(db,'students',user.uid,'progress',appId);
 const initial=(await getDocFromServer(progress)).data()?.state||null;
 let ended=false;
 let stopAuth=()=>{};
 const stop=()=>{if(ended)return;ended=true;stopAuth();onEnd?.();};
 stopAuth=onAuthStateChanged(auth,current=>{if(!current||current.uid!==user.uid)stop();});
 return {
  initial,
  async save(state){
   if(ended||auth.currentUser?.uid!==user.uid)throw Error('Η σύνδεση έληξε. Επίστρεψε στην Computer Academy και συνδέσου ξανά.');
   if(!state||typeof state!=='object'||Array.isArray(state))throw Error('Μη έγκυρη κατάσταση προόδου.');
   await setDoc(progress,{state,updatedAt:serverTimestamp()});
  },
  async exit(){ended=true;stopAuth();}
 };
}
