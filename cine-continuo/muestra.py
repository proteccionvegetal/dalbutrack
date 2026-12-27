from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parent
out=Image.new('RGB',(6*144,3*256))
for i,path in enumerate(sorted((root/'cine-preview-270x480').glob('*/*.jpg'))):
    out.paste(Image.open(path).resize((144,256)),(144*(i%6),256*(i//6)))
out.save(root/'recorrido.jpg',quality=94)
