"""
Root conftest — shared pytest fixtures.

The ``workspaces``, ``accounts``, and ``audit_logs`` tables are created by the
``0001_initial`` migration which has ``managed = True``.  The models themselves
use ``managed = False`` so Django doesn't touch the tables in production
(Supabase owns them there), but in the test database the migration creates
them normally — no runtime hacks needed.
"""
