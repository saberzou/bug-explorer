import {registerHooks} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
registerHooks({resolve(specifier, context, next) {
  return next(specifier === './review-receipt' ? './review-receipt.ts' : specifier, context);
}});
const {loadQueue,saveReviewDecision}=await import('../src/lib/review.ts');
const head='a'.repeat(40), date='2026-12-16', slug='goldenrod-soldier-beetle';
const pull=()=>({number:20,title:`Queue Goldenrod Soldier Beetle for ${date}`,head:{ref:'archer/queue-'+slug,sha:head,repo:{full_name:'saberzou/bug-explorer'}},base:{ref:'main'},state:'open',labels:[]});
const photo=(i)=>({localPath:`/bugs/photos/${slug}/${i}.jpg`,credit:'Fixture',license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',descriptionUrl:'https://commons.wikimedia.org/'});
test('approving the credited rendered packet, withdrawing, and failing closed',async t=>{
  let comments=[], missing=false, moved=false, failWrite=false;
  t.mock.method(globalThis,'fetch',async (url,init={})=>{
    const {pathname}=new URL(url);
    if(init.method==='HEAD') return new Response(null,{status:missing&&pathname.endsWith('/2.jpg')?404:200});
    if(pathname.endsWith('/pulls')) return Response.json([pull()]);
    if(pathname.endsWith('/pulls/20')){
      const p=pull(); if(moved) p.head.sha='b'.repeat(40);
      return Response.json(p);
    }
    if(pathname.endsWith('/data/bugs.json')) return Response.json([{slug,discoveredOn:date}]);
    if(pathname.endsWith('/data/bug_photos.json')) return Response.json({[slug]:[photo(1),photo(2)]});
    if(pathname.endsWith('/issues/20/comments')){
      if(init.method!=='POST') return Response.json(comments);
      if(failWrite) return new Response(null,{status:403});
      const c={id:comments.length+1,user:{id:2518543},body:JSON.parse(init.body).body};
      comments.push(c);return Response.json(c,{status:201});
    }
    assert.fail('unexpected request '+pathname);
  });
  assert.equal((await loadQueue())[0].decision,'waiting');
  assert.equal(await saveReviewDecision(20,head,'approved'),true);
  assert.equal((await loadQueue())[0].decision,'approved');
  assert.equal(await saveReviewDecision(20,head,'waiting'),true);
  assert.equal((await loadQueue())[0].decision,'waiting');
  missing=true;
  assert.equal(await saveReviewDecision(20,head,'approved'),false);
  missing=false; moved=true;
  assert.equal(await saveReviewDecision(20,head,'approved'),false);
  moved=false; failWrite=true;
  await assert.rejects(saveReviewDecision(20,head,'approved'),/could not be saved/);
  assert.equal(comments.length,2);
});
