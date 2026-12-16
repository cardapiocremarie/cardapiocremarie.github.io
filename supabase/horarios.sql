-- CreMarie: horário de funcionamento editável pelo painel do dono (rodado em 16/12/2026)
alter table public.loja add column if not exists horarios jsonb;
alter table public.loja drop constraint if exists loja_horarios_objeto;
alter table public.loja add constraint loja_horarios_objeto check (horarios is null or jsonb_typeof(horarios) = 'object');
