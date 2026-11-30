(() => {
  const copy = window.INTERFACE_COPY;
  const normal = s => s.replace(/\s+/g, ' ').trim();
  let language = 'en-IN';
  try { language = localStorage.getItem('practice-language') || 'hi-IN'; } catch {}
  const sources = new WeakMap();
  const attrs = new WeakMap();
  const t = (s) => copy[normal(String(s))]?.[language] || s;
  function translate(root = document.body) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.parentElement?.closest('script,style,textarea,[data-no-translate],[contenteditable="true"]')) continue;
      const prev = sources.get(node);
      const source = prev && node.nodeValue === prev.output ? prev.source : node.nodeValue;
      if (!normal(source)) continue;
      const translated = t(source);
      const output = translated === source ? source : source.match(/^\s*/)[0] + translated + source.match(/\s*$/)[0];
      sources.set(node, { source, output });
      if (node.nodeValue !== output) node.nodeValue = output;
    }
    for (const el of root.querySelectorAll('[placeholder],[title],[aria-label]')) {
      const map = attrs.get(el) || {};
      for (const name of ['placeholder','title','aria-label']) {
        if (!el.hasAttribute(name)) continue;
        const current = el.getAttribute(name), prev = map[name];
        const source = prev && current === prev.output ? prev.source : current;
        const output = t(source);
        map[name] = { source, output };
        if (current !== output) el.setAttribute(name, output);
      }
      attrs.set(el,map);
    }
  }
  let observer;
  function apply() {
    observer?.disconnect();
    translate();
    observer?.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['placeholder','title','aria-label']});
  }
  window.Interface = {t, get language(){return language;}, set(code){
    if (!['hi-IN','bn-IN','mr-IN','te-IN','en-IN'].includes(code)) return;
    language = code; document.documentElement.lang = code;
    try { localStorage.setItem('practice-language', code); } catch {}
    apply();
    window.dispatchEvent(new Event('interfacechange'));
  }, refresh:apply};
  // This listener is independent of decorative/demo scripts: language selection
  // continues to translate the whole page even if a demo encounters an error.
  document.addEventListener('change', event => {
    if (event.target.matches('input[name="heroLang"],input[name="jLang"]')) window.Interface.set(event.target.value);
  }, true);
  function boot() {
    document.documentElement.lang = language;
    observer = new MutationObserver(records => {
      // Translate only changed subtrees; animated KPI values must not rescan the page.
      const roots = new Set();
      for (const record of records) {
        if (record.type === 'childList') {
          for (const node of record.addedNodes) roots.add(node.nodeType === 1 ? node : node.parentElement);
        } else roots.add(record.target.nodeType === 1 ? record.target.parentElement : record.target.parentElement);
      }
      observer.disconnect();
      for (const root of roots) if (root?.isConnected) translate(root);
      observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['placeholder','title','aria-label']});
    });
    apply();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded',boot,{once:true}); else boot();
})();
