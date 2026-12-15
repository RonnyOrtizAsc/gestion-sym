-- Oficinas Marca 3 igual que la planta acotada del 19-nov (esc. 1:100):
--  · fachadas: vidrio solo en el norte (1.40 m) y en el oeste (8.00 m); lo demás es pared
--  · frentes de las 4 oficinas con vidrio; puerta del segundo baño en su lado y división del inodoro
--  · mueble que rodea la columna central (0.94 × 3.62 m) y techo nuevo a dos aguas al 7 %
-- Solo toca lo que sigue en "falta". Se puede correr más de una vez.
-- Alturas (pared 3.4 m, mueble 2.8 m) y material "block": no vienen en el plano; se ajustan en la app.
alter table public.elementos add column if not exists pendiente numeric check (pendiente > 0 and pendiente <= 100);
comment on column public.elementos.pendiente is 'Techo a dos aguas: pendiente en % (vacío = plano). El "alto" es el del alero.';

-- Vidrio: los tramos que dice el plano
update public.elementos set nombre = 'Oficinas Marca 3 · fachada norte (vidrio)', trazo = 'M464 281L489 281', x = 33.00, y = 18.09, w = 2.67, h = 0.79
  where nombre = 'Oficinas Marca 3 · fachada norte' and estado = 'falta';
update public.elementos set nombre = 'Oficinas Marca 3 · fachada oeste (vidrio)', trazo = 'M464 281L464 423.9', x = 33.00, y = 18.09, w = 0.86, h = 10.19
  where nombre = 'Oficinas Marca 3 · fachada oeste' and estado = 'falta';
update public.elementos set material = 'block', grueso = 0.15
  where nombre = 'Oficinas Marca 3 · fachada sur' and estado = 'falta' and material = 'ventanal';
update public.elementos set nombre = 'Oficinas Marca 3 · frente de oficinas (vidrio)', material = 'ventanal'
  where nombre = 'Oficinas Marca 3 · división oficinas' and estado = 'falta';
-- Puertas con el ancho del plano: principal 1.05 m, oficinas 0.95 m
update public.elementos set huecos = '[{"t":"puerta","c":[464,351.5],"w":1.05,"d":0,"h":2.1}]'::jsonb
  where nombre = 'Oficinas Marca 3 · fachada oeste (vidrio)' and estado = 'falta';
update public.elementos set huecos = (select jsonb_agg(jsonb_set(q.v, '{w}', '0.95') order by q.n) from jsonb_array_elements(huecos) with ordinality q(v, n))
  where nombre in ('Oficinas Marca 3 · frente de oficinas (vidrio)', 'Oficinas Marca 3 · gerente de marca') and estado = 'falta';
-- Baños: la pared de arriba llega a x 704 y solo lleva la puerta del primer baño
update public.elementos set trazo = 'M667.5 361L704 361', w = 3.49, huecos = '[{"t":"puerta","c":[676,361],"w":0.85,"d":0,"h":2.1}]'::jsonb
  where nombre = 'Oficinas Marca 3 · baños arriba' and estado = 'falta';

insert into public.elementos (obra_id, tipo, nombre, estado, material, grueso, alto, x, y, w, h, trazo, huecos, forma, pendiente)
select o.id, v.tipo, v.nombre, 'falta', v.material, v.grueso, v.alto, v.x, v.y, v.w, v.h, v.trazo, v.huecos::jsonb, v.forma::jsonb, v.pendiente
from (select id from public.obras where activa order by creado_en limit 1) o, (values
  ('muro', 'Oficinas Marca 3 · fachada norte (pared)', 'block', 0.15, 3.4, 34.80, 18.09, 17.36, 0.79, 'M489 281L718 281', '[]', null, null::numeric),
  ('muro', 'Oficinas Marca 3 · fachada oeste (pared)', 'block', 0.15, 3.4, 33.00, 27.49, 0.86, 3.89, 'M464 423.9L464 471', '[]', null, null),
  ('muro', 'Oficinas Marca 3 · entrada baño 2', 'block', 0.1, 2.8, 50.29, 22.24, 0.86, 1.91, 'M704 361L704 344', '[{"t":"puerta","c":[704,352.5],"w":0.85,"d":0,"h":2.1}]', null, null),
  ('muro', 'Oficinas Marca 3 · división inodoro', 'block', 0.1, 2.1, 49.33, 25.26, 2.83, 0.79, 'M690.7 390L718 390', '[{"t":"puerta","c":[712,390],"w":0.6,"d":0,"h":2.1}]', null, null),
  ('losa', 'Mueble central Marca 3', null, null, 2.8, 41.008, 22.632, 1.210, 4.250, null, '[]', '[[569.2,344],[586,344],[586,408.6],[569.2,408.6]]', null),
  ('techo', 'Techo nuevo Oficinas Marca 3', null, null, 3.4, 33.429, 18.487, 18.300, 12.500, null, '[]', null, 7)
) v(tipo, nombre, material, grueso, alto, x, y, w, h, trazo, huecos, forma, pendiente)
where not exists (select 1 from public.elementos e where e.obra_id = o.id and e.nombre = v.nombre);

-- La zona de exhibición llega hasta la fachada oeste (antes se metía debajo de las oficinas)
update public.areas set w = 15.78 where nombre = 'Exhibición GWM frente a Marca 3' and x = 17.65 and w = 23.78;
