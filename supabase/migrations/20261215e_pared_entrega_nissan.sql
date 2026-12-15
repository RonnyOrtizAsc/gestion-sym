-- AR-XX 19-nov: la pared entre la sala Nissan y la entrega va cerrada; solo lleva la puerta de las gradas (y 1134). La ventana (y 1032) no está en el plano.
update public.elementos set huecos = (select coalesce(jsonb_agg(q.v order by q.n), '[]') from jsonb_array_elements(huecos) with ordinality q(v, n) where q.v ->> 't' <> 'ventana')
  where nombre = 'Pared entre sala Nissan y café/entrega' and huecos @> '[{"t":"ventana"}]';
