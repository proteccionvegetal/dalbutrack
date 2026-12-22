const abrir=document.getElementById('tagoseed-ejemplo-abrir'), dialog=document.getElementById('tagoseed-ejemplo');
abrir.addEventListener('click',()=>{
 if(dialog.open)return;
 const frame=dialog.querySelector('iframe');
 if(!frame.hasAttribute('src'))frame.src='./ejemplo.html?v=3';
 dialog.showModal();
});
dialog.addEventListener('close',()=>abrir.focus({preventScroll:true}));
