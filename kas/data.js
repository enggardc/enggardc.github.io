// Lapisan data: menyambungkan halaman ke Supabase.
window.Kas = (() => {
  const sb = supabase.createClient(KONFIG.SUPABASE_URL, KONFIG.SUPABASE_KEY);
  const cek = r => { if (r.error) throw r.error; return r.data; };
  let data = [], kabari = () => {};
  const T = () => sb.from('kas_transaksi');
  async function muat() {
    const semua = [];
    for (let i = 0; ; i += 1000) {
      const a = cek(await T().select('*').order('id').range(i, i + 999));
      semua.push(...a);
      if (a.length < 1000) break;
    }
    data = semua; kabari(data);
  }
  return {
    masuk: async (email, password) => cek(await sb.auth.signInWithPassword({ email, password })),
    keluar: () => sb.auth.signOut({ scope: 'local' }),
    sesi: async () => (await sb.auth.getSession()).data.session,
    pantau: async f => { kabari = f; await muat(); },
    muat,
    idBaru: () => crypto.randomUUID(),
    async simpan(id, t) {
      const r = cek(await T().upsert({ ...t, id }).select().single());
      data = data.filter(x => x.id !== id).concat(r); kabari(data);
    },
    async ubah(id, t) {
      const r = cek(await T().update(t).eq('id', id).select().single());
      data = data.map(x => x.id === id ? r : x); kabari(data);
    },
    async hapus(id) { cek(await T().delete().eq('id', id)); data = data.filter(x => x.id !== id); kabari(data); },
    anggaran: async () => Object.fromEntries(cek(await sb.from('kas_anggaran').select('buku,kat,bmt')).map(r => [r.buku, { kat: r.kat, bmt: +r.bmt || 0 }])),
    // Saldo yang disimpan di BMT. Sisanya dianggap ada di BRI Koprodi.
    async simpanBmt(bmt, kat) {
      const a = cek(await sb.from('kas_anggaran').update({ bmt }).eq('buku', 'prodi').select('buku'));
      if (!a.length) cek(await sb.from('kas_anggaran').insert({ buku: 'prodi', kat, bmt }));
    },
    simpanAnggaran: async (buku, kat) => cek(await sb.from('kas_anggaran').upsert({ buku, kat }, { onConflict: 'user_id,buku' })),
  };
})();
