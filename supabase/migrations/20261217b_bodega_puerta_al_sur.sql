-- Bodega (café): la puerta va en la pared sur, en la esquina hacia la rampa (levantamiento G-06 y AR-XX 19-nov). Al este solo hay 3 ventanas: ahí no hay piso.
-- Regla de la obra: rojo = sellar o quitar; azul = construir.
update public.elementos set huecos = '[{"c":[806,877],"d":3.67,"h":1.28,"t":"ventana","w":1.8},{"c":[806,813.5],"d":3.67,"h":1.28,"t":"ventana","w":1.8},{"c":[806,748],"d":3.67,"e":"quitar","h":1.28,"t":"ventana","w":1.8}]' where nombre = 'Bodega · cara este';
update public.elementos set huecos = '[{"c":[797,911.1],"d":2.96,"h":2.0,"t":"puerta","w":0.9},{"c":[751,911.1],"d":3.67,"h":1.28,"t":"ventana","w":1.8}]' where nombre = 'Bodega · cara sur';
update public.elementos set huecos = '[{"c":[781,714.9],"d":3.67,"e":"quitar","h":1.28,"t":"ventana","w":1.8}]' where nombre = 'Bodega · cara norte';
update public.elementos set huecos = '[{"c":[722.5,748.2],"d":3.67,"e":"quitar","h":1.28,"t":"ventana","w":1.8},{"c":[722.5,815],"d":3.67,"e":"quitar","h":1.28,"t":"ventana","w":1.8},{"c":[722.5,875.8],"d":3.67,"e":"quitar","h":1.28,"t":"ventana","w":1.8},{"c":[722.5,828.7],"d":1.28,"h":0.86,"t":"ventana","w":1.34}]' where nombre = 'Bodega · cara oeste';
update public.piezas set estado = 'falta', actualizado_en = now() where idx in (1227, 1228, 1229, 1262, 1263, 1331, 1332) and estado = 'quitado';
