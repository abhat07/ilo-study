/** Mac-style alert sheet on the native <dialog>: focus trap and Esc = cancel come from the platform. */
export function ask(o: { title: string; body?: string; confirm: string; destructive?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'sheet';
    d.setAttribute('aria-label', o.title);
    const h = document.createElement('h2');
    h.textContent = o.title;
    d.append(h);
    if (o.body) {
      const p = document.createElement('p');
      p.textContent = o.body;
      d.append(p);
    }
    const form = document.createElement('form');
    form.method = 'dialog';
    const btn = (label: string, value: string, cls: string) => {
      const b = document.createElement('button');
      b.className = 'btn ' + cls;
      b.value = value;
      b.textContent = label;
      form.append(b);
      return b;
    };
    const cancel = btn('Cancel', 'no', '');
    const ok = btn(o.confirm, 'ok', o.destructive ? 'bad-fill' : 'primary');
    (o.destructive ? cancel : ok).autofocus = true;
    d.append(form);
    d.addEventListener('close', () => {
      d.remove();
      resolve(d.returnValue === 'ok');
    });
    document.body.append(d);
    d.showModal();
  });
}
