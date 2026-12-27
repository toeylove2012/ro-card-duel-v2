// Tells the player what happened to the save: it could not be written, or it could not be read.
import { onSaveFailed, takeSaveNote, loadUnifiedStore } from '../store/useGameStore.js';
import { L } from '../match/shared.js';
import { copyText, modal, toast } from './metaKit.js';

let told = -9e9;
export function watchSave() { onSaveFailed(() => { const now = performance.now(); if (now - told < 60000) return; told = now; toast(L('Not saved: this device is out of storage space', 'บันทึกไม่ได้: พื้นที่ในเครื่องเต็ม'), 'bad'); }); }
export function tellSaveNote() {
  if (document.getElementById('metaModal') || document.body.classList.contains('in-duel')) return setTimeout(tellSaveNote, 800); // another question is open: this one waits
  loadUnifiedStore(); const n = takeSaveNote(); if (!n) return; const day = n.at ? new Date(n.at).toLocaleDateString() : '';
  const m = modal({ title: L('Your save could not be read', 'อ่านเซฟไม่ได้'), body: `<p>${n.how === 'restored' ? L(`The game went back to the copy of ${day}.`, `เกมย้อนกลับไปใช้สำเนาวันที่ ${day}`) : L('There was no earlier copy, so the game started a new save.', 'ไม่มีสำเนาก่อนหน้า เกมจึงเริ่มเซฟใหม่')} ${L('The unreadable save was kept. If you have a Save Code, restore it in the Journal.', 'เซฟที่อ่านไม่ได้ถูกเก็บไว้แล้ว ถ้ามี Save Code กู้คืนได้ที่หน้าบันทึกเควสต์')}</p><div class="mm-row"><button class="mt-btn" data-raw type="button"><span>${L('Copy the unreadable save', 'คัดลอกเซฟที่อ่านไม่ได้')}</span></button><button class="mt-btn gold" data-ok type="button"><span>${L('OK', 'ตกลง')}</span></button></div>` });
  m.el.querySelector('[data-raw]').onclick = () => copyText(n.code); m.el.querySelector('[data-ok]').onclick = () => m.close();
}
