-- Puertas y ventanas existentes con el alto (H), la repisa (R) y el ancho que anota el levantamiento en "PLANTA DEMOLICIONES 011026.dwg".
update public.elementos set huecos = '[{"t":"ventana","c":[1157,61],"w":1.45,"d":0.82,"h":1.18,"e":"quitar"},{"t":"puerta","c":[1240,61],"w":1.0,"d":0,"h":2.0},{"t":"ventana","c":[1275.5,61],"w":1.0,"d":1.62,"h":0.57},{"t":"puerta","c":[1321,61],"w":0.95,"d":0,"h":2.0,"e":"quitar"}]'
  where nombre = 'Fila norte · pared sur (lockers y baños)' and jsonb_array_length(huecos) = 4;
update public.elementos set huecos = (select jsonb_agg(case when q.v ->> 't' = 'puerta' and q.v ->> 'e' = 'quitar' then q.v || '{"h":2.23}' else q.v end order by q.n) from jsonb_array_elements(huecos) with ordinality q(v, n))
  where nombre = 'Comedor · cara sur' and jsonb_array_length(huecos) > 0;
update public.elementos set huecos = (select jsonb_agg(case when q.v ->> 't' = 'ventana' then q.v || '{"d":0.97,"h":0.67}' else q.v end order by q.n) from jsonb_array_elements(huecos) with ordinality q(v, n))
  where nombre in ('Oficina supervisor · cara norte', 'Oficina supervisor · cara sur') and jsonb_array_length(huecos) > 0;
update public.elementos set huecos = (select jsonb_agg(case when q.v ->> 't' = 'ventana' and (q.v ->> 'h')::numeric = 1.28 then q.v || '{"w":1.8}' else q.v end order by q.n) from jsonb_array_elements(huecos) with ordinality q(v, n))
  where nombre in ('Bodega · cara norte', 'Bodega · cara oeste') and jsonb_array_length(huecos) > 0;
