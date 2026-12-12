import {test} from 'node:test';
import assert from 'node:assert/strict';
import {receiptBody,latestReceipt,validPacket} from '../src/lib/review-receipt.ts';
const packet={pr:20,head:'a'.repeat(40),slug:'goldenrod-soldier-beetle',date:'2026-12-16'};
const entry=(id,decision,p=packet,author=2518543)=>({id,user:{id:author},body:receiptBody(p,decision)+'\n\nfeedback'});
test('approval has the reviewed packet and exact PR head',()=>{
  assert.deepEqual(latestReceipt(packet,[entry(1,'approved')]),{id:1,decision:'approved',...packet});
  for(const p of [{...packet,head:'b'.repeat(40)},{...packet,date:'2026-12-15'},{...packet,pr:21},{...packet,slug:'different-bug'}])
    assert.equal(latestReceipt(p,[entry(1,'approved')]),null);
});
test('labels and comments from other accounts do not count',()=>{
  assert.equal(latestReceipt(packet,[entry(1,'approved',packet,10), {id:2,user:{id:2518543},body:'approved'}]),null);
});
test('undo and reject override approval even if results are out of order',()=>{
  for(const decision of ['needs-fix','waiting'])
    assert.equal(latestReceipt(packet,[entry(2,decision),entry(1,'approved')]).decision,decision);
});
test('a newer mismatched or malformed decision never exposes an older approval',()=>{
  assert.equal(latestReceipt(packet,[entry(1,'approved'),entry(2,'approved',{...packet,head:'c'.repeat(40)})]),null);
  assert.equal(latestReceipt(packet,[entry(1,'approved'),{...entry(2,'waiting'),body:'<!-- bug-explorer-review-v1 malformed -->'}]),null);
});
test('rejects invalid or injected packet metadata',()=>{
  assert.equal(validPacket({...packet,date:'2026-02-30'}),false);
  assert.throws(()=>receiptBody({...packet,slug:'x -->'},'approved'));
});
