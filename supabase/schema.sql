-- =====================================================================
--  DompetKu – Personal Finance (Supabase / PostgreSQL)  — TANPA AUTH
--  Jalankan SELURUH file ini sekali di Supabase → SQL Editor → Run.
--  Aman dijalankan ulang (idempotent): tabel/policy/fungsi di-replace,
--  seed tidak menduplikasi data.
-- =====================================================================
--
--  ⚠️ CATATAN KEAMANAN (WAJIB DIBACA)
--  Aplikasi ini sengaja TANPA login. Konsekuensinya:
--   • Anon key / publishable key ikut ter-bundle di JavaScript dan bisa
--     dilihat siapa pun yang membuka web Anda (View Source / DevTools).
--   • Siapa pun yang tahu URL web + key tersebut bisa MEMBACA seluruh data
--     keuangan dan MENAMBAH/MENGUBAH/MENGHAPUS transaksi lewat RPC.
--  Mitigasi yang sudah diterapkan di file ini:
--   • RLS aktif. Role anon hanya boleh SELECT langsung ke tabel.
--   • INSERT/UPDATE/DELETE langsung ke tabel dicabut dari anon; semua
--     penulisan WAJIB lewat fungsi RPC tervalidasi (save_transaction, dst).
--   • Saldo dihitung oleh trigger di database, sehingga client tidak bisa
--     menulis current_balance secara sembarangan.
--  Saran tambahan: jangan bagikan URL, simpan repo sebagai PRIVATE,
--  backup berkala (Ekspor CSV/Excel), dan bila suatu saat butuh keamanan
--  nyata, tambahkan Supabase Auth + policy berbasis auth.uid().
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. TABEL
-- ---------------------------------------------------------------------
create table if not exists public.accounts (
  id              uuid primary key default gen_random_uuid(),
  name            text   not null,
  code            text   not null unique,            -- BRI / DANA / CASH
  color           text   not null default '#64748b',
  initial_balance bigint not null default 0,
  current_balance bigint not null default 0,
  sort_order      int    not null default 0,
  created_at      timestamptz not null default now()
);

create table if not exists public.transactions (
  id            uuid primary key default gen_random_uuid(),
  type          text   not null check (type in ('expense','income','transfer')),
  amount        bigint not null check (amount > 0),
  account_id    uuid   not null references public.accounts(id) on delete restrict,
  to_account_id uuid            references public.accounts(id) on delete restrict,
  admin_fee     bigint not null default 0 check (admin_fee >= 0),
  category      text,
  note          text,
  occurred_at   timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  constraint tx_transfer_target check (
    (type = 'transfer' and to_account_id is not null and to_account_id <> account_id)
    or (type <> 'transfer' and to_account_id is null)
  ),
  constraint tx_category_valid check (
    (type = 'expense' and category in ('MMP','Bensin','MMS','Listrik','Lainnya'))
    or (type = 'income' and category in ('Gaji','Lainnya'))
    or (type = 'transfer')
  ),
  constraint tx_fee_only_transfer check (type = 'transfer' or admin_fee = 0)
);

create index if not exists transactions_occurred_idx      on public.transactions (occurred_at desc);
create index if not exists transactions_type_occurred_idx on public.transactions (type, occurred_at);
create index if not exists transactions_account_idx       on public.transactions (account_id);
create index if not exists transactions_to_account_idx    on public.transactions (to_account_id);

-- Satu baris saja (id = 1). week_start_day: ISO 1 = Senin … 7 = Minggu.
-- opening_carry + tracking_start = titik awal perhitungan rollover.
create table if not exists public.weekly_settings (
  id             int    primary key default 1 check (id = 1),
  weekly_limit   bigint not null default 1000000 check (weekly_limit >= 0),
  week_start_day int    not null default 1 check (week_start_day between 1 and 7),
  opening_carry  bigint not null default 0,
  tracking_start date   not null default current_date,
  updated_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. LOGIKA SALDO (trigger → selalu konsisten & atomik)
-- ---------------------------------------------------------------------
create or replace function public._apply_tx_effect(
  p_type text, p_amount bigint, p_account uuid, p_to uuid, p_fee bigint, p_sign int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_type = 'expense' then
    update accounts set current_balance = current_balance - p_sign * p_amount where id = p_account;
  elsif p_type = 'income' then
    update accounts set current_balance = current_balance + p_sign * p_amount where id = p_account;
  elsif p_type = 'transfer' then
    -- rekening asal dipotong nominal + biaya admin, tujuan menerima nominal
    update accounts set current_balance = current_balance - p_sign * (p_amount + coalesce(p_fee, 0)) where id = p_account;
    update accounts set current_balance = current_balance + p_sign * p_amount where id = p_to;
  end if;
end $$;

create or replace function public.trg_transactions_balance()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform _apply_tx_effect(old.type, old.amount, old.account_id, old.to_account_id, old.admin_fee, -1);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform _apply_tx_effect(new.type, new.amount, new.account_id, new.to_account_id, new.admin_fee, 1);
    return new;
  end if;
  return old;
end $$;

drop trigger if exists transactions_balance on public.transactions;
create trigger transactions_balance
  after insert or update or delete on public.transactions
  for each row execute function public.trg_transactions_balance();

-- Saat rekening baru dibuat → current = initial.
-- Saat initial_balance diubah → current bergeser sebesar selisihnya.
create or replace function public.trg_accounts_initial()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.current_balance := new.initial_balance;
  elsif new.initial_balance is distinct from old.initial_balance then
    new.current_balance := new.current_balance + (new.initial_balance - old.initial_balance);
  end if;
  return new;
end $$;

drop trigger if exists accounts_initial on public.accounts;
create trigger accounts_initial
  before insert or update on public.accounts
  for each row execute function public.trg_accounts_initial();

-- ---------------------------------------------------------------------
-- 3. RPC (dipanggil dari aplikasi). Satu panggilan = satu transaksi DB.
-- ---------------------------------------------------------------------
create or replace function public.save_transaction(
  p_id            uuid,
  p_type          text,
  p_amount        bigint,
  p_account_id    uuid,
  p_to_account_id uuid,
  p_admin_fee     bigint,
  p_category      text,
  p_note          text,
  p_occurred_at   timestamptz)
returns public.transactions
language plpgsql security definer set search_path = public as $$
declare r public.transactions;
begin
  if p_type not in ('expense', 'income', 'transfer') then
    raise exception 'Tipe transaksi tidak valid';
  end if;
  if coalesce(p_amount, 0) <= 0 then
    raise exception 'Nominal harus lebih dari 0';
  end if;
  if p_type <> 'transfer' then
    p_to_account_id := null;
    p_admin_fee := 0;
  elsif p_to_account_id is null or p_to_account_id = p_account_id then
    raise exception 'Rekening asal dan tujuan transfer harus berbeda';
  end if;

  if p_id is null then
    insert into transactions (type, amount, account_id, to_account_id, admin_fee, category, note, occurred_at)
    values (p_type, p_amount, p_account_id, p_to_account_id, coalesce(p_admin_fee, 0),
            p_category, nullif(trim(p_note), ''), coalesce(p_occurred_at, now()))
    returning * into r;
  else
    update transactions set
      type = p_type, amount = p_amount, account_id = p_account_id, to_account_id = p_to_account_id,
      admin_fee = coalesce(p_admin_fee, 0), category = p_category,
      note = nullif(trim(p_note), ''), occurred_at = coalesce(p_occurred_at, occurred_at)
    where id = p_id
    returning * into r;
    if not found then raise exception 'Transaksi tidak ditemukan'; end if;
  end if;
  return r;
end $$;

create or replace function public.delete_transaction(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from transactions where id = p_id;
  if not found then raise exception 'Transaksi tidak ditemukan'; end if;
end $$;

create or replace function public.update_account(
  p_id uuid, p_name text, p_color text, p_initial_balance bigint)
returns public.accounts
language plpgsql security definer set search_path = public as $$
declare r public.accounts;
begin
  update accounts set
    name = coalesce(nullif(trim(p_name), ''), name),
    color = coalesce(nullif(trim(p_color), ''), color),
    initial_balance = coalesce(p_initial_balance, initial_balance)
  where id = p_id
  returning * into r;
  if not found then raise exception 'Rekening tidak ditemukan'; end if;
  return r;
end $$;

-- Tambah rekening baru (mis. BCA, Mandiri, GoPay, OVO, Tabungan).
-- Kode: 2–12 karakter huruf besar/angka/_ dan harus unik.
create or replace function public.create_account(
  p_name text, p_code text, p_color text, p_initial_balance bigint)
returns public.accounts
language plpgsql security definer set search_path = public as $$
declare
  r public.accounts;
  v_code text := upper(trim(coalesce(p_code, '')));
  v_name text := trim(coalesce(p_name, ''));
begin
  if v_name = '' or length(v_name) > 40 then
    raise exception 'Nama rekening wajib diisi (maks. 40 karakter)';
  end if;
  if v_code !~ '^[A-Z0-9_]{2,12}$' then
    raise exception 'Kode rekening 2–12 karakter: huruf, angka, atau _';
  end if;
  if exists (select 1 from accounts where code = v_code) then
    raise exception 'Kode rekening % sudah dipakai', v_code;
  end if;
  insert into accounts (name, code, color, initial_balance, sort_order)
  values (v_name, v_code,
          coalesce(nullif(trim(p_color), ''), '#64748b'),
          coalesce(p_initial_balance, 0),
          coalesce((select max(sort_order) from accounts), 0) + 1)
  returning * into r;
  return r;
end $$;

-- Hapus rekening: hanya jika belum punya transaksi, dan bukan rekening bawaan.
create or replace function public.delete_account(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  select code into v_code from accounts where id = p_id;
  if not found then raise exception 'Rekening tidak ditemukan'; end if;
  if v_code in ('BRI', 'DANA', 'CASH') then
    raise exception 'Rekening bawaan % tidak bisa dihapus', v_code;
  end if;
  if exists (select 1 from transactions where account_id = p_id or to_account_id = p_id) then
    raise exception 'Rekening masih punya transaksi. Hapus/pindahkan transaksinya dulu.';
  end if;
  delete from accounts where id = p_id;
end $$;

-- Hitung ulang semua saldo dari nol (initial_balance + seluruh transaksi).
create or replace function public.recalculate_balances()
returns void language plpgsql security definer set search_path = public as $$
begin
  update accounts a set current_balance = a.initial_balance
    - coalesce((select sum(t.amount) from transactions t where t.type = 'expense'  and t.account_id = a.id), 0)
    + coalesce((select sum(t.amount) from transactions t where t.type = 'income'   and t.account_id = a.id), 0)
    - coalesce((select sum(t.amount + t.admin_fee) from transactions t where t.type = 'transfer' and t.account_id = a.id), 0)
    + coalesce((select sum(t.amount) from transactions t where t.type = 'transfer' and t.to_account_id = a.id), 0);
end $$;

-- ---------------------------------------------------------------------
-- 4. BUDGET MINGGUAN + ROLLOVER
--    available = carry_over (sisa minggu lalu, bisa minus)
--              + weekly_limit
--              - pengeluaran minggu ini
--    carry_over = opening_carry + (jumlah minggu lewat × limit)
--               - pengeluaran minggu-minggu lewat
--    Hanya type = 'expense' yang memotong limit (pemasukan, transfer,
--    dan biaya admin transfer TIDAK memotong limit).
-- ---------------------------------------------------------------------
create or replace function public.get_weekly_budget(
  p_tz  text        default 'Asia/Jakarta',
  p_ref timestamptz default now())
returns table (
  week_start      date,
  week_end        date,
  weekly_limit    bigint,
  carry_over      bigint,
  spent_this_week bigint,
  available       bigint,
  weeks_tracked   int,
  opening_carry   bigint,
  tracking_start  date)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  s      public.weekly_settings%rowtype;
  v_ref  date := (p_ref at time zone p_tz)::date;
  v_cur  date;
  v_first date;
  v_n    int;
  v_prev bigint;
  v_now  bigint;
begin
  select * into s from public.weekly_settings ws where ws.id = 1;
  if not found then
    s.weekly_limit := 1000000; s.week_start_day := 1; s.opening_carry := 0; s.tracking_start := v_ref;
  end if;

  v_cur   := v_ref - ((extract(isodow from v_ref)::int - s.week_start_day + 7) % 7);
  v_first := s.tracking_start - ((extract(isodow from s.tracking_start)::int - s.week_start_day + 7) % 7);
  v_n     := greatest((v_cur - v_first) / 7, 0);

  select coalesce(sum(t.amount), 0) into v_prev
    from public.transactions t
   where t.type = 'expense'
     and (t.occurred_at at time zone p_tz)::date >= v_first
     and (t.occurred_at at time zone p_tz)::date <  v_cur;

  select coalesce(sum(t.amount), 0) into v_now
    from public.transactions t
   where t.type = 'expense'
     and (t.occurred_at at time zone p_tz)::date >= v_cur
     and (t.occurred_at at time zone p_tz)::date <  v_cur + 7;

  week_start      := v_cur;
  week_end        := v_cur + 6;
  weekly_limit    := s.weekly_limit;
  carry_over      := s.opening_carry + v_n * s.weekly_limit - v_prev;
  spent_this_week := v_now;
  available       := carry_over + s.weekly_limit - v_now;
  weeks_tracked   := v_n;
  opening_carry   := s.opening_carry;
  tracking_start  := s.tracking_start;
  return next;
end $$;

-- Ubah limit: "bekukan" rollover s.d. minggu lalu dengan limit lama,
-- lalu limit baru berlaku mulai minggu ini (riwayat tidak berubah).
create or replace function public.update_weekly_limit(p_limit bigint, p_tz text default 'Asia/Jakarta')
returns public.weekly_settings
language plpgsql security definer set search_path = public as $$
declare v_carry bigint; v_ws date; r public.weekly_settings;
begin
  if p_limit is null or p_limit < 0 then raise exception 'Limit tidak valid'; end if;
  select b.carry_over, b.week_start into v_carry, v_ws from public.get_weekly_budget(p_tz, now()) b;
  update public.weekly_settings
     set weekly_limit = p_limit, opening_carry = v_carry, tracking_start = v_ws, updated_at = now()
   where id = 1
  returning * into r;
  return r;
end $$;

-- Mulai rollover dari nol pada minggu berjalan.
create or replace function public.reset_rollover(p_tz text default 'Asia/Jakarta')
returns public.weekly_settings
language plpgsql security definer set search_path = public as $$
declare v_ws date; r public.weekly_settings;
begin
  select b.week_start into v_ws from public.get_weekly_budget(p_tz, now()) b;
  update public.weekly_settings
     set opening_carry = 0, tracking_start = v_ws, updated_at = now()
   where id = 1
  returning * into r;
  return r;
end $$;

-- ---------------------------------------------------------------------
-- 5. SEED AWAL (total Rp 40.033.000)
-- ---------------------------------------------------------------------
insert into public.accounts (name, code, color, initial_balance, current_balance, sort_order) values
  ('Bank BRI',     'BRI',  '#1d4ed8', 40029000, 40029000, 1),
  ('DANA',         'DANA', '#06b6d4',     4000,     4000, 2),
  ('Cash / Tunai', 'CASH', '#16a34a',        0,        0, 3)
on conflict (code) do nothing;

insert into public.weekly_settings (id, weekly_limit, week_start_day)
values (1, 1000000, 1)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 6. RLS + HAK AKSES ROLE anon (workspace pribadi tanpa auth)
-- ---------------------------------------------------------------------
alter table public.accounts        enable row level security;
alter table public.transactions    enable row level security;
alter table public.weekly_settings enable row level security;

drop policy if exists "anon read accounts"        on public.accounts;
drop policy if exists "anon read transactions"    on public.transactions;
drop policy if exists "anon read weekly_settings" on public.weekly_settings;

create policy "anon read accounts"        on public.accounts        for select to anon, authenticated using (true);
create policy "anon read transactions"    on public.transactions    for select to anon, authenticated using (true);
create policy "anon read weekly_settings" on public.weekly_settings for select to anon, authenticated using (true);

-- Tidak ada policy INSERT/UPDATE/DELETE → penulisan langsung ke tabel ditolak.
revoke insert, update, delete, truncate on public.accounts, public.transactions, public.weekly_settings from anon, authenticated;
grant  select on public.accounts, public.transactions, public.weekly_settings to anon, authenticated;

-- Fungsi internal tidak boleh dipanggil dari luar.
revoke all on function public._apply_tx_effect(text, bigint, uuid, uuid, bigint, int) from public, anon, authenticated;
revoke all on function public.trg_transactions_balance() from public, anon, authenticated;
revoke all on function public.trg_accounts_initial()     from public, anon, authenticated;

grant execute on function public.save_transaction(uuid, text, bigint, uuid, uuid, bigint, text, text, timestamptz) to anon, authenticated;
grant execute on function public.delete_transaction(uuid)                        to anon, authenticated;
grant execute on function public.update_account(uuid, text, text, bigint)        to anon, authenticated;
grant execute on function public.create_account(text, text, text, bigint)        to anon, authenticated;
grant execute on function public.delete_account(uuid)                            to anon, authenticated;
grant execute on function public.recalculate_balances()                          to anon, authenticated;
grant execute on function public.get_weekly_budget(text, timestamptz)            to anon, authenticated;
grant execute on function public.update_weekly_limit(bigint, text)               to anon, authenticated;
grant execute on function public.reset_rollover(text)                            to anon, authenticated;

-- ---------------------------------------------------------------------
-- 7. REALTIME (sinkron otomatis antar perangkat yang sedang terbuka)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['accounts', 'transactions', 'weekly_settings'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
             when undefined_object then null;  -- publication tidak ada (bukan Supabase)
    end;
  end loop;
end $$;

-- Minta PostgREST memuat ulang skema (agar RPC baru langsung terlihat).
notify pgrst, 'reload schema';
