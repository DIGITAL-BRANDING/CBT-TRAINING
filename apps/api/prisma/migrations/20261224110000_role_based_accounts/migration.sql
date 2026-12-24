-- Public account types for the Kindness One student, teacher and commerce workspaces.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'TEACHER';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'AGENT';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'GUARDIAN';
