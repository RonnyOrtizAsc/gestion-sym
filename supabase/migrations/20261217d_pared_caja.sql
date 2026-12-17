-- Pared de la caja en la planta alta de la bodega (AR-XX 19-nov), con su puerta al oeste. Azul: por construir.
insert into public.elementos (obra_id,nombre,tipo,estado,material,trazo,x,y,w,h,alto,grueso,piso,huecos)
select obra_id,'Café · pared de la caja','muro','falta','tablaroca','M725.4 887.5L783.2 887.5',51.83,57.99,5.03,0.79,2.6,0.1,'arriba','[{"t":"puerta","c":[733.2,887.5],"d":0,"h":2.1,"w":0.87}]'::jsonb
from public.elementos where nombre='Bodega · cara sur' and not exists (select 1 from public.elementos where nombre='Café · pared de la caja');
