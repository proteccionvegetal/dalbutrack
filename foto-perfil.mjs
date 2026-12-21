export function esFoto(data){
 return typeof data==='string'&&data.length<=150000&&/^data:image\/(jpe?g|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(data);
}
export async function reducirFoto(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw Error('Usá JPG, PNG o WebP de hasta 8 MB.');
 let imagen;
 try{imagen=await createImageBitmap(file);}catch{throw Error('No pude abrir esa imagen.');}
 try{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw Error('Este navegador no pudo preparar la foto.');
  const lado=Math.min(imagen.width,imagen.height);
  const x=(imagen.width-lado)/2,y=(imagen.height-lado)/2;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(imagen,x,y,lado,lado,0,0,256,256);
  const data=canvas.toDataURL('image/jpeg',.82);
  if(!esFoto(data))throw Error('La foto superó el tamaño permitido.');
  return data;
 }finally{imagen.close();}
}
