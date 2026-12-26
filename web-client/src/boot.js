// Keep recovery independent of the editable game module. A temporary syntax
// error during an AI edit must not strand the page or erase stored input.
let baseline, candidate, stable=0;
async function watchCode(){
  try{
    const response=await fetch('/api/state',{cache:'no-store'});
    if(!response.ok)return;
    const {client_revision:revision}=await response.json();
    baseline??=revision;
    if(revision===baseline){candidate=null;stable=0;return;}
    if(candidate===revision)stable++;else{candidate=revision;stable=1;}
    if(stable>=2)location.reload();
  }catch{/* Keep the current game and drafts during service restarts. */}
}
await watchCode();
setInterval(watchCode,1100);
try{await import('./tactics.js');}
catch(error){
  const message=document.createElement('div');
  message.setAttribute('role','alert');
  message.style.cssText='position:fixed;inset:16px 16px auto;z-index:99999;background:white;border:1px solid #b45b39;padding:18px;color:#333';
  message.textContent='页面更新尚未完成。项目存档与浏览器草稿保留；代码修复后会自动恢复。';
  document.body.append(message);
  console.error(error);
}
