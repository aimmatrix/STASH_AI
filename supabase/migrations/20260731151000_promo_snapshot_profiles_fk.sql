-- FK so PostgREST can embed profiles from the snapshot table (promo-end-reconcile
-- joins them to find still-promo-shaped rows). CASCADE: a deleted account has
-- nothing to revert, its snapshot row should just go.
alter table public.promo_aug2026_snapshot
  add constraint promo_aug2026_snapshot_id_fkey
  foreign key (id) references public.profiles(id) on delete cascade;
