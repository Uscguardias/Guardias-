-- Turno americano: ciclo de mañanas, tardes, noches y libres.
-- {p:'MMTTNNLLLLLL', ini:'2027-03-01', eq:{persona:equipo}, min:personas por turno}
alter table public.sistemas add column if not exists ciclo jsonb;
