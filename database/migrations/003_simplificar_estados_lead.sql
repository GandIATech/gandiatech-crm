-- 003: simplifica el embudo por defecto a 6 estados y añade su descripción.
-- Los leads que estuvieran en "Propuesta" pasan a "Cualificado", que absorbe
-- esa etapa. La columna se añade aquí para que la migración también funcione
-- durante una actualización automática, donde el código PHP nuevo aún no se ha
-- recargado y no puede completar el esquema desde Database::migrate().

ALTER TABLE lead_statuses ADD COLUMN description VARCHAR(255) NOT NULL DEFAULT '';

UPDATE leads
SET status_id = (SELECT id FROM lead_statuses WHERE name = 'Cualificado')
WHERE status_id = (SELECT id FROM lead_statuses WHERE name = 'Propuesta')
  AND EXISTS (SELECT 1 FROM lead_statuses WHERE name = 'Cualificado');

DELETE FROM lead_statuses WHERE name = 'Propuesta';

UPDATE lead_statuses SET position = 10 WHERE name = 'Nuevo';
UPDATE lead_statuses SET position = 20 WHERE name = 'Contactado';
UPDATE lead_statuses SET position = 30 WHERE name = 'Cualificado';
UPDATE lead_statuses SET position = 40 WHERE name = 'Negociación';
UPDATE lead_statuses SET position = 50 WHERE name = 'Ganado';
UPDATE lead_statuses SET position = 60 WHERE name = 'Perdido';

UPDATE lead_statuses
SET description = 'Lead recién creado. Todavía no se ha contactado.'
WHERE name = 'Nuevo' AND (description IS NULL OR description = '');

UPDATE lead_statuses
SET description = 'Primer contacto realizado. Se está validando la necesidad y el encaje.'
WHERE name = 'Contactado' AND (description IS NULL OR description = '');

UPDATE lead_statuses
SET description = 'Hay necesidad, presupuesto y decisor. Listo para preparar una propuesta.'
WHERE name = 'Cualificado' AND (description IS NULL OR description = '');

UPDATE lead_statuses
SET description = 'Propuesta enviada. Se revisan condiciones, alcance y fecha de cierre.'
WHERE name = 'Negociación' AND (description IS NULL OR description = '');

UPDATE lead_statuses
SET description = 'Oportunidad cerrada con éxito.'
WHERE name = 'Ganado' AND (description IS NULL OR description = '');

UPDATE lead_statuses
SET description = 'Oportunidad cerrada sin éxito. Requiere motivo de pérdida.'
WHERE name = 'Perdido' AND (description IS NULL OR description = '');
