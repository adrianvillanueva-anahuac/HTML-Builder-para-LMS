// Keep editing-only colors outside the authored DOM and exported HTML.
export function setupEditingContrast() {
  const canvas = document.getElementById('canvas-container-outer');
  if (!canvas) return;
  const style = document.createElement('style');
  document.head.append(style);
  let frame = 0;
  const selector = '.editable-text[contenteditable="true"]';
  const editors = new Set(canvas.querySelectorAll<HTMLElement>(selector));
  const update = () => {
    frame = 0;
    const selectors: string[] = [];
    editors.forEach(editor => {
      if (!canvas.contains(editor) || !editor.matches(selector)) {
        editors.delete(editor);
        return;
      }
      const hasWhiteText = [editor, ...editor.querySelectorAll<HTMLElement>('*')].some(el => {
        const channels = getComputedStyle(el).color.match(/[\d.]+/g)?.map(Number);
        return channels && channels[0] >= 245 && channels[1] >= 245 && channels[2] >= 245 &&
          (channels.length < 4 || channels[3] > 0);
      });
      if (!hasWhiteText) return;
      const parts: string[] = [];
      let node: Element = editor;
      while (node !== canvas) {
        const parent = node.parentElement!;
        parts.unshift(`:nth-child(${Array.from(parent.children).indexOf(node) + 1})`);
        node = parent;
      }
      selectors.push('#canvas-container-outer > ' + parts.join(' > ') + '[contenteditable="true"]');
    });
    const rule = selectors.length ? `${selectors.join(',')} {background-color:#f3a077!important}` : '';
    if (style.textContent !== rule) style.textContent = rule;
  };
  const observer = new MutationObserver(records => {
    let dirty = false;
    for (const record of records) {
      const target = record.target;
      if (!(target instanceof Element)) continue;
      if (record.type === 'childList') {
        const added = Array.from(record.addedNodes).filter((node): node is HTMLElement => node instanceof HTMLElement);
        if (!added.length && !Array.from(record.removedNodes).some(node => node instanceof Element)) continue;
        for (const element of added) {
          if (element.matches(selector)) editors.add(element);
          element.querySelectorAll<HTMLElement>(selector).forEach(editor => editors.add(editor));
        }
        // Changing siblings can change the CSS path of an active field.
        dirty ||= editors.size > 0;
      } else {
        if (target instanceof HTMLElement && target.matches(selector)) editors.add(target);
        for (const editor of editors) {
          if (editor.contains(target) || target.contains(editor)) { dirty = true; break; }
        }
      }
    }
    if (dirty && !frame) frame = requestAnimationFrame(update);
  });
  observer.observe(canvas, {subtree:true, childList:true, attributes:true,
    attributeFilter:['contenteditable','style','class','color']});
  if (editors.size) frame = requestAnimationFrame(update);
  return () => { observer.disconnect(); cancelAnimationFrame(frame); style.remove(); };
}
