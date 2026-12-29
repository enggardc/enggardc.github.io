-- Tabel aplikasi kas. Setiap akun hanya bisa membaca dan mengubah catatannya sendiri.
create table public.kas_transaksi (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  buku text not null check (buku in ('prodi','pribadi')),
  jenis text not null check (jenis in ('masuk','keluar')),
  jumlah bigint not null check (jumlah > 0),
  kategori text not null default '',
  tanggal date not null,
  ket text not null default '' check (length(ket) <= 200),
  bukti text not null default '' check (length(bukti) <= 60),
  spj boolean,                              -- null = belum dicek
  perkiraan boolean not null default false, -- true = tanggal perkiraan
  dibuat bigint not null
);
create index on public.kas_transaksi (user_id, tanggal);

create table public.kas_anggaran (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  buku text not null check (buku in ('prodi','pribadi')),
  kat jsonb not null,
  bmt bigint not null default 0 check (bmt >= 0), -- saldo kas prodi yang disimpan di BMT
  primary key (user_id, buku)
);

alter table public.kas_transaksi enable row level security;
alter table public.kas_anggaran enable row level security;
revoke all on public.kas_transaksi, public.kas_anggaran from anon;
grant select, insert, update, delete on public.kas_transaksi, public.kas_anggaran to authenticated;

create policy "catatan sendiri" on public.kas_transaksi for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "anggaran sendiri" on public.kas_anggaran for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
