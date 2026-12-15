-- Fotos 15-dic del taller: la lámina oeste sigue puesta; en los baños la puerta del este ya se selló; la de lockers es un hueco sin hoja.
update public.piezas set estado = 'existe', actualizado_en = now() where idx in (846, 1014) and estado = 'quitado';
update public.elementos set huecos = '[{"t":"ventana","c":[1157,61],"w":1.45,"d":0.82,"h":1.18,"e":"quitar"},{"t":"puerta","c":[1240,61],"w":1.0,"d":0,"h":2.0,"e":"abierto"},{"t":"ventana","c":[1275.5,61],"w":1.0,"d":1.62,"h":0.57}]'
  where nombre = 'Fila norte · pared sur (lockers y baños)' and jsonb_array_length(huecos) = 4;
