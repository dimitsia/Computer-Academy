import {initializeApp,getApps} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getFirestore,doc,getDocFromServer,setDoc,serverTimestamp,Timestamp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const config={apiKey:'AIzaSyDH1MqXvQ1nLOLI0bsQ4A0AgV6fYnc6mhM',authDomain:'computer-academy-35f19.firebaseapp.com',projectId:'computer-academy-35f19',storageBucket:'computer-academy-35f19.firebasestorage.app',messagingSenderId:'956591709086',appId:'1:956591709086:web:8ce6915e88cdd190c7548f'};
const appFor=name=>getApps().find(a=>a.name===name)||initializeApp(config,name);
const clone=x=>x?JSON.parse(JSON.stringify(x)):{};
const completedOf=s=>new Set(Array.isArray(s?.completed)?s.completed.filter(Number.isInteger):[]);
const withTimeout=(promise,label,ms=12000)=>Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Καθυστέρηση στο βήμα: '+label+'. Έλεγξε σύνδεση internet και Firebase Rules.')),ms))]);

function chooser(candidates,selected=[],title='Ποιοι μαθητές συμμετέχουν;'){
 return new Promise(resolve=>{
  const shade=document.createElement('div');shade.style.cssText='position:fixed;inset:0;z-index:100000;background:#10243dcc;display:grid;place-items:center;padding:18px';
  const panel=document.createElement('div');panel.style.cssText='background:white;color:#173b66;border-radius:18px;padding:22px;width:min(440px,100%);max-height:85vh;overflow:auto;font:16px system-ui;box-shadow:0 20px 60px #0005';shade.append(panel);
  const h=document.createElement('h2');h.textContent=title;h.style.margin='0 0 8px';panel.append(h);
  const p=document.createElement('p');p.textContent='Επίλεξε τους μαθητές που κάθονται σε αυτόν τον υπολογιστή. Δεν χρειάζεται έναρξη μαθήματος. Η πρόοδος αποθηκεύεται χωριστά.';panel.append(p);
  const checks=[];
  for(const s of candidates){const label=document.createElement('label');label.style.cssText='display:flex;gap:10px;align-items:center;padding:10px;border:1px solid #dce6f1;border-radius:10px;margin:7px 0';const input=document.createElement('input');input.type='checkbox';input.checked=selected.includes(s.uid);input.style.cssText='width:20px;height:20px';const span=document.createElement('span');span.textContent=s.name;label.append(input,span);panel.append(label);checks.push([s,input]);}
  const actions=document.createElement('div');actions.style.cssText='display:flex;gap:10px;justify-content:flex-end;margin-top:16px';const cancel=document.createElement('button');cancel.textContent='Ακύρωση';const ok=document.createElement('button');ok.textContent='Συνέχεια';ok.style.cssText='background:#2563eb;color:white;border:0;border-radius:9px;padding:10px 16px';cancel.style.cssText='padding:10px 16px';actions.append(cancel,ok);panel.append(actions);
  const finish=v=>{shade.remove();resolve(v)};cancel.onclick=()=>finish(null);ok.onclick=()=>finish(checks.filter(([,x])=>x.checked).map(([s])=>s));document.body.append(shade);
 });
}

export async function connect(appId,onEnd){
 if(appId!=='code-heroes')throw Error('Η κοινή συνεδρία είναι διαθέσιμη προς το παρόν μόνο στο Code Heroes.');
 const app=appFor('lab-device'),auth=getAuth(app);await withTimeout(auth.authStateReady(),'έλεγχος σύνδεσης συσκευής');const device=auth.currentUser;
 if(!device)throw Error('Ο υπολογιστής δεν έχει εξουσιοδοτηθεί. Επίστρεψε στην Computer Academy.');
 const db=getFirestore(app);let stage='έλεγχος εξουσιοδότησης Η/Υ';const deviceSnap=await withTimeout(getDocFromServer(doc(db,'devices',device.uid)),stage);
 if(!deviceSnap.exists()||deviceSnap.data().active!==true)throw Error('Η εξουσιοδότηση αυτού του υπολογιστή έχει ανακληθεί.');
 const pc=deviceSnap.data().pc;stage='φόρτωση αυτόματου καταλόγου θέσεων';const lessonSnap=await withTimeout(getDocFromServer(doc(db,'smart','lesson')),stage),lesson=lessonSnap.data();
 if(!lessonSnap.exists()||!lesson?.active)throw Error('Δεν βρέθηκε ο αυτόματος κατάλογος θέσεων. Άνοιξε την Computer Academy στον υπολογιστή και ενημέρωσε τον εκπαιδευτικό.');
 const roster=(lesson.roster||[]).filter(s=>s.pc===pc&&typeof s.uid==='string');
 if(!roster.length)throw Error('Δεν έχουν οριστεί μαθητές για τον Η/Υ '+pc+'. Έλεγξε τις θέσεις στο Lab Manager.');
 stage='έλεγχος πρόσβασης στο Code Heroes';const appSnap=await withTimeout(getDocFromServer(doc(db,'apps',appId)),stage);if(!appSnap.exists()||appSnap.data().active!==true)throw Error('Η εφαρμογή δεν είναι ενεργή.');
 const candidates=[];
 for(const r of roster){if(typeof r.class==='string'&&appSnap.data().classes?.includes(r.class))candidates.push({uid:r.uid,name:r.name||'Μαθητής'});}
 if(!candidates.length)throw Error('Κανένας από τους μαθητές σε αυτόν τον Η/Υ δεν έχει πρόσβαση στο Code Heroes.');
 let selected=await chooser(candidates,[], 'Ποιοι μαθητές παίζουν τώρα;');if(!selected?.length)throw Error('Επίλεξε τουλάχιστον έναν μαθητή για να ξεκινήσεις.');
 const sessionRef=doc(db,'onlineSessions',device.uid),progressRef=uid=>doc(db,'students',uid,'progress',appId);
 let participants=new Map(),ended=false,stopAuth=()=>{};
 async function loadParticipant(s,baseline){const snap=await getDocFromServer(progressRef(s.uid));participants.set(s.uid,{student:s,personal:clone(snap.data()?.state||null),joinedAt:new Set(baseline)});}
 async function publish(){if(ended)return;await setDoc(sessionRef,{uids:[...participants.keys()],appId,expiresAt:Timestamp.fromMillis(Date.now()+2*60*60*1000),updatedAt:serverTimestamp()});}
 // Publish the selected UIDs first: Firestore rules permit the device to read
 // each student's progress only while that student belongs to this live session.
 for(const s of selected)participants.set(s.uid,{student:s,personal:null,joinedAt:new Set()});
 await publish();
 let firstState=null;
 try{
  for(let i=0;i<selected.length;i++){
   const snap=await withTimeout(getDocFromServer(progressRef(selected[i].uid)),'φόρτωση προόδου μαθητή '+selected[i].name);const state=clone(snap.data()?.state||null);
   if(i===0)firstState=state;
   participants.set(selected[i].uid,{student:selected[i],personal:state,joinedAt:new Set(completedOf(firstState))});
  }
 }catch(e){participants.clear();await publish().catch(()=>{});throw e;}
 const bar=document.createElement('div');bar.style.cssText='position:sticky;top:0;z-index:9998;background:#173b66;color:white;padding:8px 12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;font:14px system-ui';
 const names=document.createElement('span');names.textContent='Παίζουν: '+[...participants.values()].map(x=>x.student.name).join(' · ');const add=document.createElement('button');add.textContent='+ Προσθήκη μαθητή';add.style.cssText='background:#fff;color:#173b66;border:0;border-radius:8px;padding:7px 10px';bar.append(names,add);document.body.prepend(bar);
 async function addParticipant(){const remaining=candidates.filter(s=>!participants.has(s.uid));if(!remaining.length){names.textContent='Παίζουν: '+[...participants.values()].map(x=>x.student.name).join(' · ');return;}const picked=await chooser(remaining,[],'Προσθήκη μαθητή στη συνεδρία');if(!picked?.length)return;const nowBaseline=new Set(window.academyGame?.snapshot?.().completed||[]);for(const s of picked)participants.set(s.uid,{student:s,personal:null,joinedAt:nowBaseline});await publish();try{for(const s of picked)await loadParticipant(s,nowBaseline);}catch(e){for(const s of picked)participants.delete(s.uid);await publish().catch(()=>{});throw e;}names.textContent='Παίζουν: '+[...participants.values()].map(x=>x.student.name).join(' · ');}
 add.onclick=()=>addParticipant().catch(e=>{names.textContent=e.message});
 const stop=()=>{if(ended)return;ended=true;stopAuth();bar.remove();onEnd?.();};
 const {onAuthStateChanged}=await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js');stopAuth=onAuthStateChanged(auth,u=>{if(!u||u.uid!==device.uid)stop();});
 async function save(state){if(ended||auth.currentUser?.uid!==device.uid)throw Error('Η συνεδρία του υπολογιστή έληξε.');if(!state||typeof state!=='object'||Array.isArray(state))throw Error('Μη έγκυρη κατάσταση προόδου.');
  const current=completedOf(state);
  for(const [uid,p] of participants){const personal=clone(p.personal)||{level:0,completed:[],saved:{},scores:{},stars:{},skin:'blue',achievements:[]};const own=completedOf(personal);const joined=p.joinedAt;const newLevels=[...current].filter(n=>!joined.has(n));
   const merged=clone(personal);merged.completed=[...new Set([...(personal.completed||[]),...newLevels])].sort((a,b)=>a-b);merged.saved={...(personal.saved||{})};merged.scores={...(personal.scores||{})};merged.stars={...(personal.stars||{})};
   for(const n of newLevels){if(state.saved?.[n])merged.saved[n]=state.saved[n];if(state.scores?.[n]!=null)merged.scores[n]=state.scores[n];if(state.stars?.[n]!=null)merged.stars[n]=state.stars[n];}
   let level=0;while(merged.completed.includes(level))level++;merged.level=level;
   if(Array.isArray(state.achievements)){const count=merged.completed.length;const allowed=['first','ten','twenty','all','diamonds','portal','condition','hundred'];const earned=state.achievements.filter(a=>allowed.includes(a));merged.achievements=[...new Set([...(personal.achievements||[]),...earned.filter(a=>{if(a==='first')return count>=1;if(a==='ten')return count>=10;if(a==='twenty')return count>=20;if(a==='hundred'||a==='all')return count>=100;return true;})])].slice(0,8);}
   await setDoc(progressRef(uid),{state:merged,updatedAt:serverTimestamp()});p.personal=merged;
  }
 }
 return {initial:firstState,participants:()=>[...participants.values()].map(x=>x.student),addParticipant,save,async exit(){if(ended)return;await save(window.academyGame?.snapshot?.()||firstState);await setDoc(sessionRef,{uids:[],appId,expiresAt:Timestamp.fromMillis(Date.now()+60*1000),updatedAt:serverTimestamp()});ended=true;stopAuth();bar.remove();}};
}
