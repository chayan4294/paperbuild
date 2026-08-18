ALTER TABLE public.user_roles DISABLE TRIGGER guard_user_roles_writes;
INSERT INTO public.user_roles (user_id, role) VALUES ('6818fae8-2b61-4d7c-8b85-b36e82eb372b'::uuid, 'admin'::public.app_role) ON CONFLICT (user_id, role) DO NOTHING;
ALTER TABLE public.user_roles ENABLE TRIGGER guard_user_roles_writes;