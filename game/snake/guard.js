/* 访问校验：生产仅认自有域名；本地仅认作者本机凭据与工作区路径 */
(function(){
  var A = ['xiaoxing365'+'.com', 'www.xiaoxing365'+'.com',
           'xiaoxing365'+'.top', 'www.xiaoxing365'+'.top'];
  var EXPECT = 'CKL-14585f36ccd7f67ea3f6847700002f41';
  var H = String(location.hostname||'').toLowerCase();
  var P = String(location.protocol||'').toLowerCase();
  var PATH = decodeURIComponent(String(location.pathname||'')).toLowerCase();

  function deny(code){
    // 先整页替换成无权限提示，再 window.stop() 中止后续 HTML 解析，
    // 后面的 canvas / game.js 不会再插入或执行
    try {
      document.documentElement.innerHTML =
        '<head><meta charset="UTF-8"><title>访问受限</title><style>'+
        'html,body{height:100%;margin:0;background:#f7f8fa;display:flex;align-items:center;justify-content:center;'+
        'font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;color:#2b303a}'+
        '.box{text-align:center;padding:32px 40px;border:1px solid #e3e7ee;border-radius:12px;background:#fff}'+
        '.box b{font-size:20px;letter-spacing:3px;color:#e06375;display:block;margin-bottom:12px}'+
        '.box p{font-size:13px;color:#5b6472;line-height:1.8}.box small{display:block;margin-top:14px;color:#aab3c0;letter-spacing:1px}'+
        '</style></head><body><div class="box"><b>ACCESS DENIED</b>'+
        '<p>本游戏仅在 xiaoxing365.com / xiaoxing365.top 或作者本机开放</p><small>'+code+'</small></div></body>';
    } catch(e) {}
    try { window.stop(); } catch(e) {}
    throw new Error(code);
  }

  function isLocalHost(){
    return P==='file:' || !H || H==='localhost' || H==='127.0.0.1' || H==='[::1]' ||
           /^127\./.test(H) || /^10\./.test(H) || /^192\.168\./.test(H) ||
           /^169\.254\./.test(H) || /\.local$/.test(H);
  }

  function grant(){
    window['__ck'+'Guard'+'19'] = {k:0x5A17C3, t:Date.now()};
  }

  if(isLocalHost()){
    var key = window['__ckLocalKey'];
    var localOk = (typeof key === 'string' && key === EXPECT);
    // 双击本地文件时再核对作者本机路径特征，防止整包拷到别的机器双击运行
    if(P==='file:' && PATH.indexOf('xiaoxing365') < 0) localOk = false;
    if(!localOk) deny('ERR_LOCAL_05');
    grant();
    return;
  }

  if(A.indexOf(H) < 0 || (P!=='https:' && P!=='http:')) deny('ERR_DOMAIN_01');
  if(window.top !== window.self){
    var ao = location.ancestorOrigins;
    var ref = (ao && ao.length) ? ao[ao.length-1] : (document.referrer||'');
    if(ref){
      var ph = '';
      try{ ph = String(new URL(ref).hostname||'').toLowerCase(); }catch(e){ ph = ''; }
      if(A.indexOf(ph) < 0) deny('ERR_FRAME_02');
    }
  }
  grant();
  setInterval(function(){
    var h = String(location.hostname||'').toLowerCase();
    var p = String(location.protocol||'').toLowerCase();
    if(A.indexOf(h) < 0 || (p!=='https:' && p!=='http:')) deny('ERR_DOMAIN_03');
    var g = window['__ck'+'Guard'+'19'];
    if(!g || g.k !== 0x5A17C3) deny('ERR_TOKEN_04');
  }, 1000);
})();
