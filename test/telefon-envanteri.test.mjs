import test from 'node:test'; import assert from 'node:assert/strict';
import { telefonCoz as c, telefonAdresi as a, numaraDuzelt as nd } from '../site/js/asistan/telefon-envanteri.js';
const K=[{ad:'Ahmet Yılmaz',no:'+905321112233'},{ad:'Annem',no:'+905350000000'},{ad:'Ayşe',no:'+905360000000'}];
test('numara',()=>{assert.equal(nd('0532 111 22 33'),'+905321112233');assert.equal(nd('112'),'112');assert.equal(nd('+44 20 7946 0958'),'+442079460958');assert.equal(nd('laplace'),null);assert.equal(nd('12'),null)});
test('arama',()=>{for(const m of ["Ahmet'i ara","annemi ara","Ayşe'yi ara","0532 111 22 33 numarasını ara","telefonla Ahmet'i ara"]){const r=c(m,K);assert.equal(r?.kanal,'ara',m);assert.ok(r.no,m)}
 assert.deepEqual(c("Mehmet'i ara",K),{tur:'tel',kanal:'ara',kisi:'Mehmet',no:'',metin:''})});
test('mesaj',()=>{assert.deepEqual(c("WhatsApp'tan Ahmet'e yaz: geç kalıyorum",K),{tur:'tel',kanal:'whatsapp',kisi:'Ahmet Yılmaz',no:'+905321112233',metin:'geç kalıyorum'});
 assert.equal(c("Ayşe'ye mesaj at: tamam",K).kisi,'Ayşe');assert.equal(c("Ayşe'ye WhatsApp'tan mesaj gönder",K).kanal,'whatsapp');assert.equal(c('0532 111 22 33 numarasına sms gönder: selam',K).no,'+905321112233')});
test('uygulama',()=>{assert.equal(c("WhatsApp'ı aç",K).ad,'WhatsApp');assert.equal(c('youtube aç').ad,'YouTube');assert.match(c("YouTube'da Bode diyagramı aç").adres,/Bode%20diyagram/)});
test('karismaz',()=>{for(const m of ['laplace ara','ara laplace',"Ahmet'i aramayı hatırlat",'takvimi aç','Matlab aç','İFTAM grubuna gir',"Devre kartına not al: Ahmet'i ara",'notlar','xilinx aç'])assert.equal(c(m,K),null,m)});
test('adres',()=>{assert.equal(a({kanal:'whatsapp',no:'05321112233',metin:'a b&c'}),'https://wa.me/905321112233?text=a%20b%26c');assert.equal(a({kanal:'whatsapp',no:'112'}),null);assert.equal(a({kanal:'ara',no:'112'}),'tel:112')});
