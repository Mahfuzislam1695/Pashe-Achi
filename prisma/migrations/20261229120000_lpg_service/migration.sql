-- LPG, the fifth service. Alone in its migration: PostgreSQL can't use a new enum value in the
-- transaction that adds it, and the next migration inserts LPG rows.
ALTER TYPE "ServiceId" ADD VALUE 'lpg';
