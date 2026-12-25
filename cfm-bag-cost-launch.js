/* Dashboard shortcut: quote-only calculator; no ERP/stock/dispatch writes. */
(function(){
'use strict';
function mount(){
 const host=document.getElementById('view-dashboard');if(!host||document.getElementById('cfmBagCostCalculator'))return;
 const a=document.createElement('a');a.id='cfmBagCostCalculator';a.textContent='Bag Cost Calculator • Quotation';a.href=new URL('bag-cost-calculator.html',document.baseURI).href;a.target='_blank';a.rel='noopener';a.style.cssText='display:block;margin:8px 0;padding:13px;background:#1a5d47;color:white;border-radius:9px;text-decoration:none;font:750 15px system-ui;text-align:center';host.prepend(a);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
const t=setInterval(()=>{mount();if(document.getElementById('cfmBagCostCalculator'))clearInterval(t)},500);setTimeout(()=>clearInterval(t),15000);
})();
