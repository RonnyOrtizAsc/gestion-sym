-- En qué planta va cada elemento donde hay dos (bodega / café, sótano 1): null = las dos o no aplica.
alter table public.elementos add column if not exists piso text;
alter table public.elementos drop constraint if exists elementos_piso_check;
alter table public.elementos add constraint elementos_piso_check check (piso is null or piso in ('arriba', 'abajo'));
-- las dos paredes amarillas de la bodega son de la planta baja
update public.elementos set piso = 'abajo' where piso is null and trazo in ('M724 765L724 798.5', 'M807 715.1L807 893') and nombre is null;
