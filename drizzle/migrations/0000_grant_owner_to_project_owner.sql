INSERT INTO public.profiles (id, full_name, email, role_name)
VALUES ('4032917d-af79-44d6-817a-37ea3ea5a07e', 'Sath', 'varalaxmivaralaxmi979@gmail.com', 'Owner')
ON CONFLICT DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
VALUES ('4032917d-af79-44d6-817a-37ea3ea5a07e', 'owner')
ON CONFLICT DO NOTHING;

INSERT INTO public.user_tab_permissions (user_id, tab_path)
SELECT '4032917d-af79-44d6-817a-37ea3ea5a07e'::uuid, t
FROM unnest(ARRAY['/dashboard','/transactions','/inventory','/intake','/batches','/production','/plant','/mill','/production-output','/sales','/input-batches','/silos','/pending-amounts','/accountant-batches','/expenses','/collections','/cashbook','/bankbook','/loans','/suppliers','/customers','/parties','/govt-obligations','/reports','/users','/attendance','/storage','/settings','@action:issue_to_production_manager']) AS t
ON CONFLICT DO NOTHING;