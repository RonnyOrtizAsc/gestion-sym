-- Las plantas acotadas ya van dibujadas en el 2D: las notas de las demás hojas apuntan a la planta.
update public.planos set ver = null, nota = case when nota like '%techo%' then 'Hoja de octubre. El techo de Marca 3 cambió: para esa parte vale «Techo nuevo Marca 3».'
  when nota like '%oficinas%' then 'Hoja de octubre. Las oficinas de Marca 3 cambiaron: para esa parte vale la planta.' else 'Hoja de octubre. Si algo no cuadra, vale la planta.' end
where ver is not null;
