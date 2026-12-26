-- Respuestas que ha gastado cada cuenta cada día. No se guarda nada de lo que se habla.
CREATE TABLE IF NOT EXISTS usage (
  uid TEXT NOT NULL,
  day TEXT NOT NULL,
  replies INTEGER NOT NULL,
  PRIMARY KEY (uid, day)
);
