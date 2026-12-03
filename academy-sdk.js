import {initializeApp,getApps} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getFirestore,doc,getDocFromServer,setDoc,deleteDoc,onSnapshot,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
const config={apiKey:'AIzaSyDH1MqXvQ1nLOLI0bsQ4A0AgV6fYnc6mhM',authDomain:'computer-academy-35f19.firebaseapp.com',projectId:'computer-academy-35f19',storageBucket:'computer-academy-35f19.firebasestorage.app',messagingSenderId:'956591709086',appId:'1:956591709086:web:8ce6915e88cdd190c7548f'};
export async function connect(appId,onEnd){
 const requestId=sessionStorage.getItem('academy-session'); if(!requestId)throw Error('Άνοιξε πρώτα την Computer Academy.');
 const app=getApps().find(a=>a.name==='lab-device')||initializeApp(config,'lab-device');
 const auth=getAuth(app); await auth.authStateReady(); if(!auth.currentUser)throw Error('Ο Η/Υ δεν είναι εξουσιοδοτημένος.');
 const db=getFirestore(app), ref=doc(db,'onlineSessions',auth.currentUser.uid);
 const s=(await getDocFromServer(ref)).data();
 if(!s||s.requestId!==requestId||s.expiresAt.toMillis()<=Date.now())throw Error('Η συνεδρία έληξε. Συνδέσου ξανά.');
 const progress=doc(db,'students',s.uid,'progress',appId); let ended=false;
 const stop=()=>{if(!ended){ended=true;onEnd();}};
 onSnapshot(ref,x=>{const d=x.data();if(!d||d.requestId!==requestId||d.expiresAt.toMillis()<=Date.now())stop()},stop);
 setTimeout(stop,Math.max(0,s.expiresAt.toMillis()-Date.now()));
 const initial=(await getDocFromServer(progress)).data()?.state||null;
 return {initial,async save(state){if(ended)throw Error('Η συνεδρία έληξε');await setDoc(progress,{state,updatedAt:serverTimestamp()});},async exit(){await deleteDoc(ref);sessionStorage.removeItem('academy-session');}};
}
