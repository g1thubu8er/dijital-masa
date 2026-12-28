# Dijital Masa — telefon yayını

Bu depo yalnız telefon arayüzünü (`site/`) ve Cloudflare rölesini (`worker/`) içerir. Veriler
sahibinin bilgisayarında durur; telefon onlara röle üzerinden ulaşır, bilgisayar kapalıyken
değişiklikleri kendinde biriktirip bilgisayar açılınca aktarır. Bu depoda veri yoktur.

- Arayüz: GitHub Pages (Actions ile yayınlanır)
- Röle: Cloudflare Worker + SQLite Durable Object (Workers Free planı)
- Yayın: `.github/workflows/yayinla.yml` — gizli değerler `CLOUDFLARE_API_TOKEN`, `MASA_SIRRI`

Asıl proje bilgisayardadır; bu depo iki yönlü eşitlenir. Nasıl çalışılacağı: `TELEFON-DEGISIKLIKLERI.md`.
