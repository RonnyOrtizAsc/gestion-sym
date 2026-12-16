-- Gradas sin nombre borradas el 16-dic (sala Nissan; no están en el plano). Esto las regresa.
insert into public.elementos (id, obra_id, tipo, estado, x, y, w, h, creado_en, huecos)
values ('00735af5-d636-457b-ba8e-2863655caf56', '415e58df-9bc7-4efd-8fdb-0456b17e7cc0', 'grada', 'falta', 44.17, 79.13, 7.57, 0.6, '2026-11-04 21:50:32.58032+00', '[]')
on conflict (id) do nothing;
