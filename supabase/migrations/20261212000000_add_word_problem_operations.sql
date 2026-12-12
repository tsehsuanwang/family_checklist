-- Adds two word-problem practice types to math routines:
--   area_word       - area word problems (area not covered, combined area)
--   equation_match  - multiple choice: which story matches this × or ÷ equation
alter table public.routines
  drop constraint if exists routines_math_operations_check;

alter table public.routines
  add constraint routines_math_operations_check
  check (
    cardinality(math_operations) > 0
    and math_operations <@ array[
      'addition',
      'subtraction',
      'multiplication',
      'division',
      'time',
      'area',
      'perimeter',
      'shapes',
      'area_word',
      'equation_match'
    ]::text[]
  );
