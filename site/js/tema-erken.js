// İlk boyamadan önce temayı uygular (klasik betik, <head> içinde): açık temada siyah parlama olmasın.
// Asıl tema mantığı js/tema.js'tedir; anahtar ikisinde aynı olmalı.
try {
  if (localStorage.getItem('tezgah:tema') === 'acik') {
    document.documentElement.dataset.tema = 'acik';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#fff');
  }
} catch {
  /* depolama kapalıysa koyu tema kalır */
}
