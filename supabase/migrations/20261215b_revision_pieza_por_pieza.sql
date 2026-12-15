-- Revisión elemento por elemento (15-dic): manda el AR-XX del 19-nov; alturas y cuadros de puertas y ventanas, del juego del 1 y 5 de octubre
-- (AR-08 secciones, AR-09/AR-10 cuadros, AR-12/AR-14 cielos) y lo existente, de G-02 y G-06. No borra elementos.

-- ===== Oficinas Marca 3: fachada 3.40, vidrio y puertas 2.10, divisiones 2.60, cielo 2.40, alero 2.75 (sección tipo D1 del AR-08)
update public.elementos set material = 'densglass', grueso = 0.12, alto = 3.4, huecos = '[{"t":"ventana","c":[476.5,281],"w":1.25,"d":0,"h":2.1}]'
  where nombre = 'Oficinas Marca 3 · fachada norte (vidrio)' and estado = 'falta';
update public.elementos set material = 'densglass', grueso = 0.12, alto = 3.4,
  huecos = '[{"t":"ventana","c":[464,311.8],"w":3.25,"d":0,"h":2.1},{"t":"puerta","c":[464,351.5],"w":1.05,"d":0,"h":2.1},{"t":"ventana","c":[464,392],"w":3.40,"d":0,"h":2.1}]'
  where nombre = 'Oficinas Marca 3 · fachada oeste (vidrio)' and estado = 'falta';
update public.elementos set material = 'densglass', alto = 3.4 where estado = 'falta' and nombre in
  ('Oficinas Marca 3 · fachada norte (pared)', 'Oficinas Marca 3 · fachada oeste (pared)', 'Oficinas Marca 3 · fachada sur', 'Oficinas Marca 3 · pared este');
update public.elementos set material = 'tablaroca', alto = 2.6, huecos =
  '[{"t":"ventana","c":[480.2,426],"w":1.60,"d":0,"h":2.1},{"t":"puerta","c":[504,426],"w":0.95,"d":0,"h":2.1},{"t":"ventana","c":[530,426],"w":1.60,"d":0,"h":2.1},{"t":"puerta","c":[554,426],"w":0.95,"d":0,"h":2.1},{"t":"ventana","c":[584.7,426],"w":2.10,"d":0,"h":2.1},{"t":"puerta","c":[613.5,426],"w":0.95,"d":0,"h":2.1},{"t":"ventana","c":[639.7,426],"w":1.60,"d":0,"h":2.1},{"t":"puerta","c":[664,426],"w":0.95,"d":0,"h":2.1}]'
  where nombre = 'Oficinas Marca 3 · frente de oficinas (vidrio)' and estado = 'falta';
update public.elementos set material = 'tablaroca', alto = 2.6 where estado = 'falta' and material = 'block' and nombre like 'Oficinas Marca 3 · %';
update public.elementos set alto = 2.4 where nombre = 'Mueble central Marca 3' and estado = 'falta';
update public.elementos set alto = 2.75 where nombre = 'Techo nuevo Oficinas Marca 3' and estado = 'falta';

-- ===== Caseta de vigilancia: puerta en la pared este y sus 3 ventanas (V-31, V-32 y V-33); alto medido en la fachada lateral
update public.elementos set alto = 4.0, huecos = '[{"t":"ventana","c":[932,1407.5],"w":1.0,"d":1.7,"h":0.4}]' where id = 'cb507307-0dae-4482-9077-e1e4890be9d5' and estado = 'falta';
update public.elementos set alto = 4.0, huecos = '[{"t":"puerta","c":[966,1417],"w":0.8,"d":0,"h":2.05},{"t":"ventana","c":[966,1436],"w":1.0,"d":1.1,"h":1.0}]' where id = 'a82d7fa2-6379-4b3b-a62e-67e6cccecb42' and estado = 'falta';
update public.elementos set alto = 4.0, huecos = '[{"t":"ventana","c":[955,1446],"w":1.0,"d":1.1,"h":1.0}]' where id = 'ba66eb39-5fe0-4c3c-ab2e-de74c9a1827f' and estado = 'falta';
update public.elementos set alto = 4.0 where id = 'cf331c0a-f2ff-42fc-a71c-8440f77a4f60' and estado = 'falta';
update public.elementos set trazo = 'M941 1407.5L941 1446', huecos = '[{"t":"puerta","c":[941,1417],"w":0.8,"d":0,"h":2.1}]' where id = 'fea93c64-8c2f-4a0f-8066-6cd2d258a524' and estado = 'falta';
-- ===== Basurero: block de 3.20 m (rectificar en sitio)
update public.elementos set alto = 3.2 where nombre = 'Basurero' and estado = 'falta';

-- ===== Comedor: ventana que se conserva en su lugar, lo que se sella y las dos puertas nuevas
update public.elementos set huecos = '[{"t":"ventana","c":[711,54],"w":1.75,"d":0.62,"h":1.6,"e":"quitar"}]' where id = '1a313765-75b2-4f5f-bef9-f9e15cd64752';
update public.elementos set huecos = '[{"t":"ventana","c":[749.7,100],"w":1.65,"d":0.62,"h":1.6},{"t":"puerta","c":[786.6,100],"w":1.0,"d":0,"h":2.1,"e":"quitar"},{"t":"puerta","c":[817,100],"w":0.95,"d":0,"h":2.1,"e":"falta"},{"t":"puerta","c":[837.5,100],"w":0.7,"d":0,"h":2.1,"e":"falta"}]'
  where id = '43ce054d-e263-45a7-9856-5e516096321d';
-- ===== Fila norte: frente al lavamanos va la ventana existente (no una puerta); puerta PM-3 en su hueco; se sellan la ventana oeste y la puerta del este
update public.elementos set huecos = '[{"t":"ventana","c":[1155.5,61],"w":1.4,"d":1.3,"h":1.0,"e":"quitar"},{"t":"puerta","c":[1240,61],"w":1.0,"d":0,"h":2.0},{"t":"ventana","c":[1275.5,61],"w":0.95,"d":2.0,"h":0.5},{"t":"puerta","c":[1321,61],"w":0.95,"d":0,"h":2.4,"e":"quitar"}]'
  where id = 'b63c0c0e-8cd4-486a-a0b6-150abcd53296';
update public.elementos set x = 82.349, y = 0.461, w = 5.367, h = 0.526, forma = '[[1143,7],[1217.5,7],[1217.5,15],[1143,15]]' where nombre = 'Lockers (pared norte)' and estado = 'falta';
update public.elementos set x = 82.349, y = 3.355, w = 5.403, h = 0.526, forma = '[[1218,59],[1143,59],[1143,51],[1218,51]]' where nombre = 'Lockers (pared sur)' and estado = 'falta';
update public.elementos set x = 82.889, y = 2.039, w = 4.647, h = 0.461, forma = '[[1150.5,31],[1215,31],[1215,38],[1150.5,38]]' where nombre = 'Banca del desvestidero' and estado = 'falta';
-- ===== Supervisor: los vidrios V-14 y V-15 a los lados de las puertas de la división
update public.elementos set huecos = '[{"t":"ventana","c":[882,188],"w":1.2,"d":0,"h":2.1,"e":"falta"},{"t":"puerta","c":[882,208.5],"w":0.9,"d":0,"h":2.1},{"t":"puerta","c":[882,226.8],"w":0.9,"d":0,"h":2.1},{"t":"ventana","c":[882,247],"w":1.2,"d":0,"h":2.1,"e":"falta"}]'
  where id = '54ccb0c3-537f-4118-b682-0cb937979ecd' and estado = 'en_proceso';
-- ===== Café (hoy bodega): ventanas que el plano manda a sellar (norte, oeste y la primera del este)
update public.elementos e set huecos = (select jsonb_agg(case when q.v ->> 't' = 'ventana' and (e.nombre <> 'Bodega · cara este' or (q.v #>> '{c,1}')::numeric < 760) then q.v || '{"e":"quitar"}' else q.v end order by q.n)
  from jsonb_array_elements(e.huecos) with ordinality q(v, n)) where e.nombre in ('Bodega · cara norte', 'Bodega · cara oeste', 'Bodega · cara este') and e.material = 'caseta' and jsonb_array_length(e.huecos) > 0;

-- ===== Lo que trae el plano nuevo y faltaba
insert into public.elementos (obra_id, tipo, nombre, estado, alto, x, y, w, h, forma, huecos)
select o.id, v.tipo, v.nombre, 'falta', v.alto, round(v.x0 / 13.88, 3), round(v.y0 / 15.2, 3), round((v.x1 - v.x0) / 13.88, 3), round((v.y1 - v.y0) / 15.2, 3),
  jsonb_build_array(jsonb_build_array(v.x0, v.y0), jsonb_build_array(v.x1, v.y0), jsonb_build_array(v.x1, v.y1), jsonb_build_array(v.x0, v.y1)), '[]'
from (select id from public.obras where activa order by creado_en limit 1) o, (values
  ('losa', 'Elemento decorativo de fachada · GWM', 7.77, 187.4, 446.3, 195.2, 482.3),
  ('losa', 'Elemento decorativo de fachada · Chery', 7.29, 194.3, 958.0, 201.7, 994.0),
  ('losa', 'Muro o rótulo frente a exhibición GWM (por confirmar)', 2.4, 245.1, 321.1, 256.0, 430.1),
  ('columna', 'Poste exhibición GWM norte', 3.4, 271.9, 347.8, 275.9, 351.8),
  ('columna', 'Poste exhibición GWM sur', 3.4, 271.9, 403.2, 275.9, 407.2),
  ('columna', 'Poste mueble central norte', 2.4, 575.6, 346.5, 579.6, 350.5),
  ('columna', 'Poste mueble central sur', 2.4, 575.6, 401.7, 579.6, 405.7)
) v(tipo, nombre, alto, x0, y0, x1, y1)
where not exists (select 1 from public.elementos e where e.obra_id = o.id and e.nombre = v.nombre);

-- ===== Piezas del plano: divisiones del café y pared oeste de los baños Chery (van, por construir); pedestal existente de la esquina (G-06)
update public.piezas set estado = 'falta', actualizado_en = now() where estado = 'quitado' and idx in (1176, 1177, 1178, 1179, 1227, 1228, 1229, 1262, 1263, 1331, 1332);
update public.piezas set estado = 'existe', actualizado_en = now() where estado = 'quitado' and idx in (820, 1398);
