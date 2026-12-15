-- Deja las Oficinas Marca 3 como estaban antes de la migración 20261215 (no toca lo que ya se marcó construido).
delete from public.elementos where estado = 'falta' and nombre in ('Oficinas Marca 3 · fachada norte (pared)', 'Oficinas Marca 3 · fachada oeste (pared)',
  'Oficinas Marca 3 · entrada baño 2', 'Oficinas Marca 3 · división inodoro', 'Mueble central Marca 3', 'Techo nuevo Oficinas Marca 3');
update public.elementos set nombre = 'Oficinas Marca 3 · fachada norte', trazo = 'M464 281L718 281', w = 19.16 where nombre = 'Oficinas Marca 3 · fachada norte (vidrio)' and estado = 'falta';
update public.elementos set nombre = 'Oficinas Marca 3 · fachada oeste', trazo = 'M464 281L464 471', h = 13.29, huecos = '[{"t":"puerta","c":[464,351.5],"w":0.95,"d":0,"h":2.1}]' where nombre = 'Oficinas Marca 3 · fachada oeste (vidrio)' and estado = 'falta';
update public.elementos set material = 'ventanal', grueso = 0.1 where nombre = 'Oficinas Marca 3 · fachada sur' and estado = 'falta';
update public.elementos set nombre = 'Oficinas Marca 3 · división oficinas', material = 'block' where nombre = 'Oficinas Marca 3 · frente de oficinas (vidrio)' and estado = 'falta';
update public.elementos set huecos = (select jsonb_agg(jsonb_set(q.v, '{w}', '0.9') order by q.n) from jsonb_array_elements(huecos) with ordinality q(v, n))
  where nombre in ('Oficinas Marca 3 · división oficinas', 'Oficinas Marca 3 · gerente de marca') and estado = 'falta';
update public.elementos set trazo = 'M667.5 361L718 361', w = 4.50, huecos = '[{"t":"puerta","c":[676,361],"w":0.8,"d":0,"h":2.1},{"t":"puerta","c":[710.4,361],"w":0.75,"d":0,"h":2.1}]'
  where nombre = 'Oficinas Marca 3 · baños arriba' and estado = 'falta';
update public.areas set w = 23.78 where nombre = 'Exhibición GWM frente a Marca 3' and x = 17.65 and w = 15.78;
