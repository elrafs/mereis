/* Testes dos limites por categoria (Alpha 00.14).
   Rodar: node tests/limites.test.cjs   (precisa do Playwright com Chromium) */
const {chromium}=require('playwright');
const path=require('path');
const assert=require('assert');

const URL='file://'+path.resolve(__dirname,'..','index.html');
let passed=0,failed=0;
async function t(name,fn){try{await fn();passed++;console.log('  ✓ '+name);}catch(e){failed++;console.log('  ✗ '+name+'\n    '+e.message.split('\n').join('\n    '));}}

(async()=>{
  const browser=await chromium.launch();
  const page=await browser.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:/,r=>r.abort()); // sem internet: cotações e nuvem falham rápido
  await page.goto(URL);
  await page.evaluate(()=>localStorage.clear());await page.reload();

  const say=async txt=>{const n=await page.evaluate('S.chat.length');await page.evaluate(x=>send(x),txt);
    return page.evaluate(n=>S.chat.slice(n).filter(m=>m.f==='reis').map(m=>m.h).join('\n---\n'),n);};

  console.log('Limites por categoria');
  await t('define limite pelo chat',async()=>{const r=await say('limite de comida 100');
    assert.match(r,/Limite definido/);assert.match(r,/100,00/);assert.strictEqual(await page.evaluate('S.cfg.limits.comida'),100);});
  await t('gasto abaixo de 80% não avisa',async()=>{const r=await say('50 de salgado');assert.doesNotMatch(r,/⚠️|⛔/);});
  await t('chegar em 80% avisa uma vez',async()=>{const r=await say('30 de pizza');assert.match(r,/⚠️/);assert.match(r,/80%/);assert.match(r,/Restam/);
    const r2=await say('saldo');assert.doesNotMatch(r2,/⚠️ .*Comida/);});
  await t('passar do limite avisa',async()=>{const r=await say('30 de coxinha');assert.match(r,/⛔/);assert.match(r,/passou do limite/);assert.match(r,/10,00/);});
  await t('"limites" lista o status',async()=>{const r=await say('limites');assert.match(r,/Limites de/);assert.match(r,/110,00 de R\$\s?100,00/);});
  await t('"quanto falta de comida?" responde',async()=>{const r=await say('quanto falta de comida?');assert.match(r,/passou/);});
  await t('desfazer baixa o nível e permite avisar de novo',async()=>{await say('desfaz'); // tira a coxinha: volta pra 80
    assert.deepStrictEqual(await page.evaluate('month(mk(new Date())).lim'),{comida:80});
    await page.evaluate(()=>{const k=mk(new Date());const e=month(k).entries.find(x=>x.t==='s'&&x.v===30);removeEntry(k,e.id);renderAll();});
    assert.deepStrictEqual(await page.evaluate('month(mk(new Date())).lim'),{});
    const r=await say('35 de lanche');assert.match(r,/⚠️/);});
  await t('formas alternativas de definir',async()=>{await say('limite 400 pra mercado');assert.strictEqual(await page.evaluate('S.cfg.limits.mercado'),400);
    await say('coloca um limite de lazer de 200 reais');assert.strictEqual(await page.evaluate('S.cfg.limits.lazer'),200);
    await say('limite de saúde 1,5 mil');assert.strictEqual(await page.evaluate('S.cfg.limits.saude'),1500);});
  await t('definir acima do gasto já feito avisa na resposta, sem alerta duplicado',async()=>{await say('80 no uber');const r=await say('limite de transporte 50');
    assert.match(r,/30,00 acima/);assert.doesNotMatch(r,/---/);});
  await t('remover limite',async()=>{let r=await say('tira o limite de lazer');assert.match(r,/removido/);assert.strictEqual(await page.evaluate('S.cfg.limits.lazer'),undefined);
    r=await say('limite de saude zero');assert.match(r,/removido/);});
  await t('categoria sem limite explica como criar',async()=>{const r=await say('quanto posso gastar com pets?');assert.match(r,/ainda não tem limite/);});
  await t('não atrapalha o cadastro de cartão',async()=>{const r=await say('novo cartão Nubank limite 5000 fecha dia 3 vence dia 10');
    assert.strictEqual(await page.evaluate('S.cfg.cards.length'),1);assert.doesNotMatch(r,/Limite definido/);});
  await t('não atrapalha "quanto gastei com comida?"',async()=>{const r=await say('quanto gastei com comida?');assert.match(r,/Comida fora em/);});
  await t('Painel mostra as barras e o editor salva',async()=>{await page.evaluate(()=>go('painel'));
    const txt=await page.textContent('#v-painel');assert.match(txt,/Limites por categoria/);assert.match(txt,/Comida fora/);
    await page.click('#limEd');await page.fill('[data-lim="pets"]','150');await page.fill('[data-lim="mercado"]','');
    await page.click('#sheet .acts button:last-child');
    assert.deepStrictEqual(await page.evaluate('Object.keys(S.cfg.limits).sort()'),['comida','pets','transporte']);
    assert.match(await page.textContent('#v-painel'),/Pets/);
    assert.match(await page.textContent('#v-painel'),/acima do limite/);});
  await t('aviso pelo formulário do Extrato também chega',async()=>{await page.evaluate(()=>go('lanc'));
    await page.evaluate(()=>{formT='s';renderLanc.open=true;renderLanc();});
    await page.fill('#fV','130');await page.selectOption('#fC','pets');await page.click('#fAdd');
    const last=await page.evaluate('S.chat[S.chat.length-1].h');assert.match(last,/Pets/);assert.match(last,/80%|⚠️/);});
  await t('limites sobrevivem a recarregar o app',async()=>{await page.reload();assert.strictEqual(await page.evaluate('S.cfg.limits.pets'),150);});
  await t('dados antigos sem "limits" abrem sem erro',async()=>{await page.evaluate(()=>{const d=JSON.parse(localStorage.getItem('mereis_alpha'));delete d.cfg.limits;localStorage.setItem('mereis_alpha',JSON.stringify(d));});
    await page.reload();const r=await say('limites');assert.match(r,/ainda não tem limites/);});
  await t('sem erros de JavaScript na página',async()=>{assert.deepStrictEqual(errors,[]);});

  await browser.close();
  console.log(`\n${passed} passaram, ${failed} falharam`);process.exit(failed?1:0);
})();
