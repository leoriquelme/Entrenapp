import {firebaseConfig} from './firebase-config.js';
let auth,db,api,user=null,ready=false,busy=false,syncing=false,pending=false,error='',message='',generation=0,job=null;
const local=()=>window.RitmoLocal;
const status=()=>document.querySelector('#cloud-status'),ui=()=>document.querySelector('#cloud-ui');
const baseKey=uid=>'ritmo21-v2:baseline:'+uid;
function baseline(uid){try{return localStorage.getItem(baseKey(uid))}catch{return null}}
function setBase(uid,payload){try{localStorage.setItem(baseKey(uid),payload);return true}catch{return false}}
function current(uid,g){return user?.uid===uid&&generation===g&&local()?.uid()===uid}
function pretty(e){if(e.code==='auth/unauthorized-domain')return 'Autoriza leoriquelme.github.io en Firebase Authentication.';if(e.code==='auth/popup-blocked'||e.code==='auth/popup-closed-by-user')return 'No se completó el acceso con Google. Prueba Safari o Chrome, o usa correo y contraseña.';return e.message||e.code||'Error desconocido'}
function add(label,fn){let b=document.createElement('button');b.className='secondary';b.style.marginTop='9px';b.textContent=label;b.onclick=fn;ui()?.append(b)}
function render(){let el=ui(),st=status();if(!el||!st)return;
 if(!firebaseConfig){st.textContent='Firebase no configurado.';return}
 if(!ready){st.textContent=error||'Verificando sesión…';return}
 st.textContent=error||(user?(syncing?'Sincronizando…':message||'Respaldo automático habilitado en esta cuenta.'):'Modo invitado · inicia sesión para sincronizar.');
 el.replaceChildren();
 if(busy){let p=document.createElement('p');p.textContent='Procesando…';el.append(p);return}
 if(user){let p=document.createElement('p');p.className='tiny muted';p.textContent=user.email||'Cuenta conectada';el.append(p);
 add('Sincronizar ahora',()=>schedule(true));
 add('Restaurar respaldo de Firebase',restore);
 add('Reemplazar respaldo remoto',forcePush);
 add('Cerrar sesión',signOut);
 let note=document.createElement('p');note.className='tiny muted';note.style.marginTop='10px';note.textContent='Los cambios se guardan localmente y se respaldan con internet. Si hay diferencias con otro dispositivo, se pausa la subida hasta que elijas restaurar o reemplazar. Exporta JSON antes de reemplazar.';el.append(note);return}
 for(let [id,label,type] of [['cloud-email','Correo electrónico','email'],['cloud-pass','Contraseña','password']]){let l=document.createElement('label');l.htmlFor=id;l.textContent=label;let i=document.createElement('input');i.id=id;i.type=type;i.autocomplete=type==='email'?'email':'current-password';el.append(l,i)}
 add('Iniciar sesión con Google',()=>task(()=>api.signInWithPopup(auth,new api.GoogleAuthProvider())));
 add('Iniciar sesión',()=>login(false));add('Crear cuenta',()=>login(true));
}
async function task(fn){if(busy)return;busy=true;error='';render();try{await fn()}catch(e){error=pretty(e)}finally{busy=false;render()}}
function login(create){let email=document.querySelector('#cloud-email').value.trim(),pass=document.querySelector('#cloud-pass').value;if(!email||pass.length<6){error='Ingresa correo y contraseña de al menos 6 caracteres.';render();return}task(()=>create?api.createUserWithEmailAndPassword(auth,email,pass):api.signInWithEmailAndPassword(auth,email,pass))}
function signOut(){if(local().isEditing()){local().notify('Finaliza o cancela tu entrenamiento antes de cerrar sesión.');return}if(syncing||pending){if(!confirm('Hay cambios que podrían estar pendientes de respaldo. Se mantienen en esta cuenta en el dispositivo. ¿Cerrar sesión?'))return}task(()=>api.signOut(auth))}
function schedule(explicit=false){if(!user||!ready||!local()||local().uid()!==user.uid)return;if(!local().hasSaved()&&!explicit){message='Sin historial local. Restaura el respaldo existente antes de entrenar en este dispositivo.';render();return}
 pending=true;if(!navigator.onLine){message='Sin conexión: cambios guardados en este dispositivo.';render();return}if(!syncing&&!busy)job=drain();}
async function drain(){if(syncing||busy||!user)return;syncing=true;error='';render();let uid=user.uid,g=generation;
 try{while(pending&&current(uid,g)){pending=false;let payload=JSON.stringify(local().snapshot());if(!local().hasSaved()){message='No hay cambios locales. Restaura tu respaldo si ya tienes uno.';break}
 const known=baseline(uid);if(known===payload){message='Sin cambios pendientes en este dispositivo.';continue}
 if(new TextEncoder().encode(payload).length>750000)throw Error('Respaldo demasiado grande; exporta JSON.');
 const ref=api.doc(db,'users',uid,'backups','current');
 await api.runTransaction(db,async tx=>{if(!current(uid,g))throw Error('La cuenta cambió');let snap=await tx.get(ref),remote=snap.exists()?snap.data().payload:null;
 if(remote===payload)return;
 if(remote!==known)throw Error('Hay un respaldo remoto diferente. Exporta el historial local y elige restaurar o reemplazar; no se sobrescribió nada.');
 if(!current(uid,g))throw Error('La cuenta cambió');tx.set(ref,{payload,updatedAt:api.serverTimestamp()})});
 if(!current(uid,g))break;if(!setBase(uid,payload))throw Error('Respaldo guardado, pero no se pudo registrar la versión local.');message='Sincronizado · '+new Date().toLocaleTimeString('es-CL',{hour:'2-digit',minute:'2-digit'});
 }}catch(e){if(current(uid,g)){error=pretty(e);pending=true}}finally{syncing=false;job=null;render();if(user&&generation!==g&&pending&&!busy&&navigator.onLine)job=drain()}}
async function restore(){if(!user||busy||syncing)return;if(local().isEditing()){local().notify('Finaliza o cancela la sesión antes de restaurar.');return}if(!confirm('¿Reemplazar el historial local de esta cuenta por el respaldo de Firebase? Exporta JSON primero si deseas conservarlo.'))return;
 const uid=user.uid,g=generation;await task(async()=>{let snap=await api.getDocFromServer(api.doc(db,'users',uid,'backups','current'));if(!current(uid,g))return;if(!snap.exists())throw Error('No existe un respaldo remoto.');let raw=snap.data().payload;if(!local().replace(JSON.parse(raw)))throw Error('No se pudo guardar el historial restaurado.');if(!setBase(uid,raw))throw Error('No se pudo registrar la versión local.');pending=false;message='Respaldo restaurado';local().notify(message);});}
async function forcePush(){if(!user||busy||syncing)return;if(!local().hasSaved()){local().notify('No hay historial guardado para subir.');return}if(!confirm('Esta acción reemplaza TODO el respaldo remoto con el historial local actual. Exporta primero el respaldo que quieras conservar. ¿Continuar?'))return;
 let uid=user.uid,g=generation,payload=JSON.stringify(local().snapshot());await task(async()=>{if(new TextEncoder().encode(payload).length>750000)throw Error('Respaldo demasiado grande');if(!current(uid,g))return;await api.setDoc(api.doc(db,'users',uid,'backups','current'),{payload,updatedAt:api.serverTimestamp()});if(!current(uid,g))return;if(!setBase(uid,payload))throw Error('No se pudo registrar la versión local');pending=JSON.stringify(local().snapshot())!==payload;message='Respaldo remoto reemplazado';local().notify(message);});if(pending)schedule();}
window.RitmoCloud={render,changed:()=>schedule()};render();
window.addEventListener('online',()=>{if(user)schedule()});
if(firebaseConfig)(async()=>{try{const base='https://www.gstatic.com/firebasejs/11.10.0/';const [a,b,c]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);let app=a.initializeApp(firebaseConfig);auth=b.getAuth(app);db=c.getFirestore(app);api={...b,...c};b.onAuthStateChanged(auth,u=>{generation++;user=u;pending=false;error='';message='';ready=true;local()?.switchAccount(u?.uid||null);render();if(u){if(busy)setTimeout(()=>{if(user?.uid===u.uid)schedule()},0);else schedule()}},e=>{error=pretty(e);render()});}catch(e){error='Firebase no disponible. Los entrenamientos de invitado se guardan localmente.';render()}})();
